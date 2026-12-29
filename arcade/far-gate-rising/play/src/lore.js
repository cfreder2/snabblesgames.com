// Far Gate Rising — the words.
//
// A self-contained ES module: no imports, pure data and small pure functions. It runs the same in
// Node and in the browser and never touches the sim. Everything is deterministic for a given `rng`
// (any function returning a float in [0, 1), e.g. galaxy.js `mulberry(seed)`; `rngFrom(seed)` below
// is the same generator, for callers that only have a number).
//
// ---------------------------------------------------------------------------------------------- API
//   line(kind, ctx?, rng?)            -> string   one filled line of that kind; '' for an unknown kind. Where the kind
//                                        has speakers it picks one (see below); ctx.out = {} receives { speaker }
//   lineWithSpeaker(kind, ctx?, rng?) -> { text, speaker }   the same line and who said it (speaker is null for narration)
//   speaker(kind, ctx?, rng?)         -> { id, name, gov, role, portrait, tier, arch, ship } | null   who turns up for this
//                                        kind and ctx (gov, tier, arch, mood, persona). ctx.who names them outright;
//                                        ctx.seed or ctx.id makes the draw stable (the same ship is the same person);
//                                        ctx.dead lists ids that are gone for this galaxy. Unnamed people come back as
//                                        'crowd:<gov>.<role>:<n>' with a name, a manner and a face from that role's pool;
//                                        given ctx.species the id is 'crowd:<gov>.<role>:<n>:<species>', and the face, the
//                                        name (from that people's pool) and the lines are all of that people. A ship the sim
//                                        names (ctx.seed, ctx.who or ctx.species) gets a crowd speaker for any bark or hail
//   lineBy(speakerId, kind, ctx?, rng?) -> string  that person's line for the situation: their own, else their role's,
//                                        else the plain shared pool; '' when ctx.not has used them all up
//   lastSpeaker()                     -> the speaker line() chose on its last call
//   forget(kind?) / memory(n?)        -> the draw avoids the last 64 lines of each kind (a line comes back only when every
//                                        line that fits has been said, and then the one said longest ago); the same request
//                                        twice (kind, ctx and rng) gives the same answer. forget() clears it, memory(n) sizes it
//   speciesName(species, rng?, gov?)  -> a name of that people ('Tavik Orrum-Nine', 'Dakko of Karrow'); humans by government
//   namePeople(name)                  -> which people's pool a name comes from ('human' for the government pools), or null
//   portraitFor(speakerId)            -> string | null   a key under art/portraits (a named painting, or one from the pool)
//   PEOPLE                            -> the cast: id -> { species, name, gov, role, tier, arch, portrait, pool, address, quirks, ship }
//   useManifest(manifest)             -> hand over art/portraits/manifest.json: portrait species, pool faces, people's keys
//   REPORTER / setReporter({ id, name, voice })   who reports to the captain in log.*, saga.* and ai.*: Lowry saying
//                                        "we" by default; voice 'I' turns those lines to the first person singular
//   SPECIES                           -> the seven peoples: key -> { name, plural, adj, others, blurb }
//                                        (human, insect, jelly, lizard, raptor, avian, crust)
//   speciesOf(speakerId)              -> a key of SPECIES: a named person's, a crowd speaker's by their face, else 'human'
//   speciesIssues(list?)              -> [{ who, species, word, text }]  lines that contradict the speaker's body
//   RIVALS                            -> rival name -> persona id (name, face and voice agree)
//   strings() / tics(list?) / TIC_CAPS -> every string with its kind and speaker; the banned shapes counted; the caps
//   lines(kind, ctx?)                 -> string[] every line that ctx could produce, whoever says it (for tests, previews)
//   kinds()                           -> string[] every kind
//   variants(kind)                    -> number   how many templates the kind holds, across all speakers
//   describePlanet(ctx, rng?)         -> string   2-3 sentences: type x government x tech x population x state
//                                        ctx: { type, gov, tech, pop, capital, inhabited, state }; state is one of
//                                        plague festival blockade tribute closed famine boom outbreak glut shortage
//                                        black, or a list of them (the first is used)
//   blurb(id)                         -> string   one line for a hull, outfit or bay id; 'refit:arms', 'comm:food' and
//                                        'legacy:trade' name the other tables (a bare id tries them in that order)
//   rival(seed, name?)                -> { persona, label, intro, name, id, portrait }  the rival: by name if RIVALS knows it
//   the(name)                         -> string   "the Veteran Corsair": adds the article a ship's name wants
//   personName(gov, rng?, withTitle?) / shipName(gov, rng?) / barName(gov, rng?)   names in a government's manner
//   STORY_ARCS                        -> five arcs in the shape of data.js STORIES, with the scenes added
//   storyText(arc, act, ctx?)         -> { arc, title, kind, blurb, client, boss, hull, offer, accept, decline,
//                                          beats[], taunt, phases[], done, recap, previously[] }  (null if no such act)
//   epilogue(n)                       -> string   the Rift mystery, one step per crossing (n = crossings so far, from 1)
//   EPILOGUES                         -> string[] the sixteen that advance it (eight codas cycle after them)
//   STRINGS_EXTRA / STRING_ALT_EXTRA  -> the Independent and pirate strings, in the shape of STRINGS / STRING_ALT
//   STRING_TEXT                       -> the raw scenes
//   stringText(gov, step, branch, telling, ctx?) -> { title, offer, accept, decline, done, dilemma, stakes, found }
//                                        step 0..3 as indexed in STRINGS[gov].steps (after the sim's swap);
//                                        branch null | 'a' | 'b' (the option's `id` or `need`); telling 0 | 1;
//                                        ctx { planet, system, name, to, foe }; unknown lookups give a plain fallback
//   stringMeta(gov)                   -> { contact, intro, finale }
//   CAST                              -> the recurring people: bartenders, the fence, the inspector, the crew
//   NAMES                             -> the raw pools
//   rngFrom(seed)                     -> rng
//   check(data?)                      -> string[] problems found; pass the data.js module to check coverage too
//   stats()                           -> { kinds, variants, otherLines, lines, words, people, speakers, by, tics }
//
// ctx is a plain object; every field is optional. Fields a template reads:
//   gov       'fed' | 'reb' | 'aur' | 'none' | 'pir'   whose voice, whose space (a government's name works too)
//   name      a ship or a person, as it reads mid-sentence: "the Veteran Corsair", "Dravis the Pale",
//             "the Halcyon Dawn" (use the(name) for ships). Also a job's title, an outfit's name, a reason.
//   ship      the player's hull name ("Mule Freighter");  hull: any other hull name
//   planet, system, galaxy                             place names
//   amount    credits: a number (formatted here as sim.js fmt does) or a string already formatted
//   cargo     a commodity name (lower-cased here);  n: a count;  rank: a rating or standing name;  perk: a charter
//   rival     the rival's name;  won / lost: the rival's wins and losses;  meets: how often you have met
//   persona   the rival's persona id (from rival(seed));  tier: pirate tier 1..5
//   mood      tribute: cocky | wary | desperate | polite;  planet: defiant | frightened | bargaining
//   order     trader | explorer | hunter (captain's order) or formation | defend | attack | hold (fleet)
//   trait     settled | war | nebula | plague | sparse | lawless;  event: an EVENTS key
//   arch      interceptor | brawler | sniper | capital | leader | ace | coward | fanatic | raider | ambusher
//   ptype     a planet type (terran, ocean, desert, ice, volcanic, gas, barren, station)
//   phase     boss phase 1..3;  away: seconds away;  milestone: hull | rating | chart | fortune | rift | story |
//             galaxy | bay | charter | tribute | capture
//   to, foe   stringText only: the government a branch turns to or on
//   call.* and saga.* kinds use the sim's own parameter names: target, friend, lead, why, sys, port, from,
//             sides, a, b, kills, epithet, gift, escapes, helped, won (see sim.js CALLS and SAGA)
//   not       a string or strings already shown, to avoid repeating;  strict: true makes line() answer '' when
//             every fitting line is in `not` (so the game says nothing rather than repeat);  fresh: false draws without
//             the memory of recent lines
//   who, seed, id, dead   see speaker() above
//   mood 'mean' or mean: true   a frightening pirate (MEAN pools); trade: boarder | gunner | pilot | engineer | surgeon |
//             quartermaster | navigator | scavenger | preacher | captain | warlord picks that trade's line where one exists
//   species   one of the SPECIES keys: picks a people's own crowd or mean line (a speaker's own species is the default)
//   met       { n, how }: times met before, and how the last meeting went from our side (paid | fought | fled | beaten |
//             spared | helped; the rival also takes won). Draws history lines where the speaker has them
// Kinds after.<id> (after.marr, after.fallow, ...) are a story or string person met again once their business is done.
// Kinds renown.* and nemesis.* are the galaxy reacting to the captain's fame (section "renown", near the end).
// Kinds fleet.<gov>.* and titan.<kind>.* are the nations' warship lines and the seven titans (section "fleets and titans").
//   foe, by   a gov key (fleet.<gov>.battle, titan.<kind>.fallen): {foeNation}/{byNation} 'Rhask', {foeName}/{byName} 'Ranges'
//   (gov gives {govNation}/{govName} the same way.) Kinds can.*, kit.*, plunder.*, raid.*, pirate.title.*, haven.work.* are piracy (section "piracy").
// A template never prints "undefined": `{field}` makes the variant ineligible when the field is
// missing, and `{field|fallback}` prints the fallback. A kind always has a variant that needs nothing.
// A kind with selectors (`by`) draws from the pools its ctx matches, then its general pool.
//
// The people and how they talk are in docs/CAST.md; the world, the Rift and the plots in docs/STORY.md.

// ------------------------------------------------------------------------------------------ engine
export function rngFrom(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickOf = (a, rng) => a[Math.min(a.length - 1, Math.floor((rng ? rng() : Math.random()) * a.length))];
const has = v => v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && Number.isNaN(v));
function money(n) {
  if (typeof n !== 'number') return String(n);
  n = Math.round(n); const a = Math.abs(n);
  if (a >= 1e12) return (n / 1e12).toFixed(2) + 'T';
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k';
  return n.toLocaleString('en-US');
}
const GOV_WORDS = {
  fed:  { govName: 'the Meridian Federation', govShort: 'the Federation', govAdj: 'Federation' },
  reb:  { govName: 'the Free Colonies',       govShort: 'the Colonies',   govAdj: 'Colonial' },
  aur:  { govName: 'the Aurelian Empire',     govShort: 'the Empire',     govAdj: 'Aurelian' },
  none: { govName: 'the independent worlds',  govShort: 'the Independents', govAdj: 'independent' },
  pir:  { govName: 'the Outer Rim Pirates',   govShort: 'the Rim',        govAdj: 'Rim' },
};
const GOV_ALIAS = { federation: 'fed', 'meridian federation': 'fed', colonies: 'reb', 'free colonies': 'reb', colonial: 'reb', aurelian: 'aur', 'aurelian empire': 'aur', empire: 'aur',
  pirates: 'pir', pirate: 'pir', 'outer rim pirates': 'pir', independent: 'none', independents: 'none' };
// The nations of the other peoples (data.js GOVS kes, ool, rha, tol). They have no `{govName}` words here; a template keyed
// by one of them (log.dock, log.arrive) is theirs, and anything else falls back as it always has.
const NATION_ALIAS = { kes: 'kes', concord: 'kes', 'kessin concord': 'kes', ool: 'ool', tide: 'ool', 'oolan tide': 'ool', rha: 'rha', ranges: 'rha', 'rhask ranges': 'rha', tol: 'tol', holds: 'tol', 'tolm holds': 'tol' };
const NATION_OF = { human: 'fed', lizard: 'reb', avian: 'aur', insect: 'kes', jelly: 'ool', raptor: 'rha', crust: 'tol' };
// The seven nations in words, for fields that carry a gov key (a fleet action's `foe`, a titan's killer `by`): the adjective and the noun.
const NATION_WORD = { fed: ['Federation', 'Federation'], reb: ['Colonial', 'Colonies'], aur: ['Aurelian', 'Empire'], kes: ['Kessin', 'Concord'], ool: ['Oolan', 'Tide'], rha: ['Rhask', 'Ranges'], tol: ['Tolm', 'Holds'] };
const WORDS = ['nil', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = n => (Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : String(n));

// What a template may read beyond what the caller passed: worked out once per call.
function derive(ctx) {
  ctx = ctx || {};
  // the sim sometimes knows a government by its name ("Federation", "Meridian Federation") rather than its id
  const gid = GOV_WORDS[ctx.gov] ? ctx.gov : GOV_ALIAS[String(ctx.gov || '').toLowerCase()] || null;
  const c = { ...(GOV_WORDS[gid] || {}), ...ctx };
  if (gid) c.gov = gid; else if (NATION_ALIAS[String(ctx.gov || '').toLowerCase()]) c.gov = NATION_ALIAS[String(ctx.gov).toLowerCase()];   // the four newer nations, by id or short name
  if (has(c.amount)) c.amount = money(c.amount);
  // commodity names come capitalised ("Medical Supplies"); mid-sentence they read better without
  if (has(c.cargo)) c.cargo = String(c.cargo).toLowerCase().replace(/\baurelian\b/, 'Aurelian').replace(/\bdreamleaf\b/, 'Dreamleaf');
  if (c.to && GOV_WORDS[c.to]) c.toName = GOV_WORDS[c.to].govShort;
  if (c.foe && GOV_WORDS[c.foe]) c.foeAdj = GOV_WORDS[c.foe].govAdj;
  if (has(c.fitting)) c.fitted = 'yes';   // plunder.cargo: a fitting came off her too
  for (const f of ['foe', 'by', 'gov']) { const w = typeof c[f] === 'string' && NATION_WORD[c[f]]; if (w) { c[f + 'Nation'] = w[0]; c[f + 'Name'] = w[1]; } }
  if (has(c.n)) { c.nWord = count(+c.n); c.s = +c.n === 1 ? '' : 's'; }
  if (has(c.won)) c.wonWord = count(+c.won);
  if (has(c.lost)) c.lostWord = count(+c.lost);
  // the rival's score as he sees it: `won` is his wins, `lost` his losses
  if (!c.state && (has(c.won) || has(c.lost) || has(c.meets))) {
    const w = +c.won || 0, l = +c.lost || 0, m = has(c.meets) ? +c.meets : w + l + 1;
    c.state = m <= 1 && w + l === 0 ? 'first' : w - l >= 3 ? 'crushing' : l - w >= 3 ? 'crushed' : w > l ? 'ahead' : l > w ? 'behind' : 'even';
  }
  if (!c.span && has(c.away)) { const s = +c.away; c.span = s < 900 ? 'minutes' : s < 6 * 3600 ? 'hours' : s < 36 * 3600 ? 'day' : s < 7 * 86400 ? 'days' : 'long'; }
  if (c.span === 'short') c.span = 'minutes'; else if (c.span === 'medium') c.span = 'hours';   // the UI's names for the same spans
  if (has(c.tier)) c.tier = String(c.tier);
  if (has(c.phase)) c.phase = String(c.phase);
  return c;
}
const TOKEN = /\{([A-Za-z]+)(?:\|([^{}]*))?\}/g;
function fillable(t, c) {
  TOKEN.lastIndex = 0; let m;
  while ((m = TOKEN.exec(t))) if (m[2] === undefined && !has(c[m[1]])) return false;
  return true;
}
function fill(t, c) {
  // `s` (the plural ending) is the one field whose empty value is meant
  return t.replace(TOKEN, (_, f, alt) => (has(c[f]) || (f === 's' && c.s === '') ? String(c[f]) : alt === undefined ? '' : alt));
}
// A filled token may open a sentence ("the Veteran Corsair peels away"): give it its capital.
// A name passed with its article into a template that has one ("the the Halcyon Dawn") is mended too.
const cap = s => s.replace(/\b(the) the\b/gi, '$1').replace(/(^["'(]?|[.?!]["']? +["'(]?|: ")([a-z])/g, (_, pre, ch) => pre + ch.toUpperCase());
const K = {};          // kind -> string[] | { by: field | field[], <key>: string[], _: string[] }
const allOf = k => (Array.isArray(k) ? k : Object.keys(k).filter(x => x !== 'by').flatMap(x => k[x]));
function poolsFor(k, c) {
  if (Array.isArray(k)) return [k];
  const out = [], hit = [];
  for (const f of [].concat(k.by || [])) { const key = has(c[f]) ? String(c[f]) : null; if (key && k[key]) hit.push(...k[key]); }
  if (hit.length) out.push(hit);
  if (k._) out.push(k._);
  out.push(allOf(k));
  return out;
}
function eligible(kind, ctx) {
  const k = K[kind]; if (!k) return [];
  const c = derive(ctx), skip = new Set([].concat(c.not || []));
  for (const pool of poolsFor(k, c)) {
    const ok = pool.filter(t => fillable(t, c)).map(t => cap(fill(t, c)));
    if (ok.length) { const fresh = ok.filter(s => !skip.has(s)); return fresh.length ? fresh : ok; }
  }
  return [];
}
// ---------------------------------------------------------------------------------------- speakers
// Lines keyed by who says them (docs/CAST.md). Three layers, tried in this order:
//   SAY[id][kind]      a named person's own lines for the situation
//   CROWD[role][kind]  hand-written lines for anyone of that role ('pir.low', 'fed.patrol', ...), with a
//                      few per manner (gruff, nervous, cheery, weary) for the unnamed crowd
//   K[kind]            the plain shared pool
// WHO[kind] says who may turn up: { who: ids | { by, <key>: ids, _: ids }, crowd: role | { by, ... }, named: share }.
const SAY = {}, CROWD = {}, WHO = {};
// SPL[kind][species]: what an unnamed person of one people says (docs/STORY.md, "Peoples"). Drawn for a speaker of that
// people, before their role's lines most of the time; never for anyone else.
const SPL = {};
const spl = (kind, species, pool) => { if (!SPECIES_KEYS.includes(species)) throw new Error('spl: no people ' + species); const k = (SPL[kind] = SPL[kind] || {}); k[species] = (k[species] || []).concat(pool); };
const SPECIES_KEYS = ['human', 'insect', 'jelly', 'lizard', 'raptor', 'avian', 'crust'];
const say = (id, kind, pool) => { (SAY[id] = SAY[id] || {})[kind] = pool; };
const crowd = (role, kind, pool) => { (CROWD[role] = CROWD[role] || {})[kind] = pool; };
const who = (kind, rule) => { WHO[kind] = rule; };
const MANNERS = ['gruff', 'nervous', 'cheery', 'weary'];
// Three more layers, all optional and all hand-written:
//   MEAN[kind]       pirates who are frightening, not charming: asked for with ctx.mood = 'mean' or ctx.mean = true,
//                    and by trade where it helps (ctx.trade: boarder, gunner, pilot, engineer, surgeon, quartermaster,
//                    navigator, scavenger, preacher, captain, warlord)
//   MET[who][kind]   lines that depend on history: ctx.met = { n, how } (times met before, and how the last meeting
//                    went: paid, fought, fled, beaten, spared, helped). `who` is a person id or a crowd role
//   species keys in a crowd pool: lines only one of the six peoples would say (ctx.species, or the speaker's own)
const MEAN = {}, MET = {};
const mean = (kind, pool) => { MEAN[kind] = pool; };
const met = (id, kind, pool) => { (MET[id] = MET[id] || {})[kind] = pool; };
const also = (role, kind, key, lines) => { const c = (CROWD[role] = CROWD[role] || {}); if (Array.isArray(c[kind])) c[kind] = { _: c[kind] }; const p = (c[kind] = c[kind] || { _: [] }); p[key] = (p[key] || []).concat(lines); };
const add = (kind, key, lines) => { const k = K[kind]; if (Array.isArray(k)) k.push(...lines); else k[key] = (k[key] || []).concat(lines); };
const isMean = c => c.mean === true || c.mood === 'mean';
const metKeys = c => { const m = c.met; if (!m || typeof m !== 'object') return []; const n = +m.n || 0; return [n > 0 && has(m.how) ? String(m.how) : null, n <= 0 ? 'first' : n === 1 ? 'second' : 'old'].filter(Boolean); };

// ----------------------------------------------------------------------------------------- peoples
// The six peoples who share the five powers with humankind (docs/STORY.md, "Peoples"). `name` is what they call
// themselves, `others` what a dockhand calls them.
export const SPECIES = {
  human:  { name: 'Human', plural: 'humans', adj: 'human', others: 'people', blurb: 'The greedy people. Everything has a price with them: a toll, a ransom, a bribe, their own captain. They quit a fight that stops paying, and come back for more.' },
  insect: { name: 'Kessin', plural: 'Kessin', adj: 'Kessin', others: 'hivers', blurb: 'The office or the wing is the hive, and the hive comes first. They state their business before their name, follow a matter like a trail, and never break formation.' },
  jelly:  { name: 'Oolan', plural: 'Oolan', adj: 'Oolan', others: 'glassheads', blurb: 'Sea people in glass helmets who will not be hurried. Their light changes when they shade the truth. Startle one and her ship shocks yours dead in space, without malice, and drifts on.' },
  lizard: { name: 'Mesket', plural: 'Mesket', adj: 'Mesket', others: 'sunfolk', blurb: 'Patient farmers who want warmth and a rock to hold. Slow and cross in the cold, and quick to drop what they carry to get away.' },
  raptor: { name: 'Rhask', plural: 'Rhask', adj: 'Rhask', others: 'runners', blurb: 'Pack hunters, and deadly. They come six at a time, run down anything that flees, and respect a captain who holds course.' },
  avian:  { name: 'Sirren', plural: 'Sirren', adj: 'Sirren', others: 'featherfolk', blurb: 'Bird people of many flights. A flock mobs the biggest ship, disables it and tows it home to feed the nest. They notice your paint and forget nothing.' },
  crust:  { name: 'Tolm', plural: 'Tolm', adj: 'Tolm', others: 'shellbacks', blurb: 'Salvagers who want a good shell and a hole they can defend. They strip plating and bays, not cargo, and some will make a wreck to have one.' },
};
// A painting's species, from its file name (fed_patrol_insect_1); the named cast carry theirs in PEOPLE.
const KEY_SPECIES = {};   // portrait key -> species, from art/portraits/manifest.json (useManifest) 
const speciesOfKey = key => { key = String(key || ''); if (KEY_SPECIES[key]) return KEY_SPECIES[key]; const m = /_(insect|jelly|lizard|raptor|avian|crust)_/.exec(key); if (m) return m[1];
  return Object.values(POOLS).some(a => a.includes(key)) || /^cast_/.test(key) ? 'human' : null; };
// Hand the portrait manifest to the library: its `species` map (key -> species), its `pools` (so new pool faces,
// the mean pirates included, are dealt to crowd speakers) and its `people` map (id -> key). Safe to call more than once.
export function useManifest(m) {
  if (!m || typeof m !== 'object') return false;
  for (const k of Object.keys(m.species || {})) if (SPECIES[m.species[k]]) KEY_SPECIES[k] = m.species[k];
  for (const gov of Object.keys(m.pools || {})) for (const role of Object.keys(m.pools[gov] || {})) { const key = `${gov}.${role === 'mercenary' ? 'mercenary' : role}`, list = m.pools[gov][role]; if (Array.isArray(list)) POOLS[key] = [...new Set([...(POOLS[key] || []), ...list])]; }
  for (const id of Object.keys(m.people || {})) if (PEOPLE[id] && typeof m.people[id] === 'string') PEOPLE[id].portrait = m.people[id];
  for (const n of Object.keys(m.rivalNames || {})) RIVAL_FACE[n.replace(/^Captain\s+/i, '').trim()] = m.rivalNames[n];
  return true;
}
// The species of a speaker id: a named person's own, a crowd member's from the face they were dealt, else 'human'.
export function speciesOf(id) {
  const p = PEOPLE[id]; if (p) return SPECIES[p.species] ? p.species : 'human';
  return /^crowd:/.test(String(id || '')) ? speciesOfKey(portraitFor(id)) || 'human' : 'human';
}
// The portrait pools of art/portraits/manifest.json, by crowd role (kept in step with the manifest; useManifest adds any new ones).
const POOLS = {
  'fed.patrol': ['fed_patrol_1', 'fed_patrol_2', 'fed_patrol_3', 'fed_patrol_insect_1', 'fed_patrol_insect_2', 'fed_patrol_4', 'fed_patrol_5', 'fed_patrol_insect_3'],
  'fed.customs': ['fed_customs_1', 'fed_customs_2', 'fed_customs_insect_1', 'fed_customs_insect_2', 'fed_customs_3', 'fed_customs_4', 'fed_customs_insect_3', 'fed_customs_insect_4'],
  'reb.militia': ['reb_militia_1', 'reb_militia_2', 'reb_militia_3', 'reb_militia_lizard_1', 'reb_militia_raptor_1', 'reb_militia_4', 'reb_militia_5', 'reb_militia_lizard_2'],
  'reb.trader': ['reb_trader_1', 'reb_trader_2', 'reb_trader_lizard_1', 'reb_trader_lizard_2', 'reb_trader_3', 'reb_trader_4', 'reb_trader_lizard_3', 'reb_trader_insect_1'],
  'aur.officer': ['aur_officer_1', 'aur_officer_2', 'aur_officer_3', 'aur_officer_avian_1', 'aur_officer_avian_2', 'aur_officer_4', 'aur_officer_avian_3', 'aur_officer_avian_4'],
  'aur.courtier': ['aur_courtier_1', 'aur_courtier_2', 'aur_courtier_avian_1', 'aur_courtier_avian_2', 'aur_courtier_3', 'aur_courtier_avian_3', 'aur_courtier_avian_4', 'aur_courtier_avian_5'],
  'none.trader': ['none_trader_1', 'none_trader_2', 'none_trader_3', 'none_trader_jelly_1', 'none_trader_crust_1', 'none_trader_4', 'none_trader_lizard_1', 'none_trader_jelly_2'],
  'none.mercenary': ['none_merc_1', 'none_merc_2', 'none_merc_lizard_1', 'none_merc_jelly_1', 'none_merc_3', 'none_merc_raptor_1', 'none_merc_crust_1', 'none_merc_insect_1'],
  'pir.low': ['pir_low_1', 'pir_low_2', 'pir_low_3', 'pir_low_raptor_1', 'pir_low_crust_1', 'pir_low_mean_1', 'pir_low_mean_2', 'pir_low_mean_3', 'pir_low_mean_4', 'pir_low_mean_5', 'pir_low_mean_6', 'pir_low_mean_7', 'pir_low_mean_8', 'pir_low_mean_9', 'pir_low_mean_10', 'pir_low_mean_11', 'pir_low_mean_12'],
  'pir.captain': ['pir_captain_1', 'pir_captain_2', 'pir_captain_3', 'pir_captain_raptor_1', 'pir_captain_insect_1', 'pir_captain_mean_1', 'pir_captain_mean_2', 'pir_captain_mean_3', 'pir_captain_mean_4', 'pir_captain_mean_5', 'pir_captain_mean_6', 'pir_captain_mean_7', 'pir_captain_mean_8', 'pir_captain_mean_9', 'pir_captain_mean_10', 'pir_captain_mean_11', 'pir_captain_mean_12', 'pir_captain_mean_13', 'pir_captain_mean_14'],
  'pir.warlord': ['pir_warlord_1', 'pir_warlord_2', 'pir_warlord_crust_1', 'pir_warlord_raptor_1', 'pir_warlord_mean_1', 'pir_warlord_mean_2', 'pir_warlord_mean_3', 'pir_warlord_mean_4', 'pir_warlord_mean_5', 'pir_warlord_mean_6', 'pir_warlord_mean_7', 'pir_warlord_mean_8', 'pir_warlord_mean_9', 'pir_warlord_mean_10'],
  'any.official': ['gov_official_1', 'gov_official_2', 'gov_official_3', 'gov_official_insect_1', 'gov_official_jelly_1', 'gov_official_4', 'gov_official_lizard_1', 'gov_official_avian_1'],
  'any.merchant': ['merchant_distress_1', 'merchant_distress_2', 'merchant_distress_lizard_1', 'merchant_distress_jelly_1', 'merchant_distress_3', 'merchant_distress_4', 'merchant_distress_insect_1', 'merchant_distress_avian_1', 'merchant_distress_crust_1', 'merchant_distress_raptor_1'],
  'any.bounty_hunter': ['bounty_hunter_1', 'bounty_hunter_2', 'bounty_hunter_raptor_1', 'bounty_hunter_insect_1', 'bounty_hunter_lizard_1', 'bounty_hunter_jelly_1'],
  'any.escort_captain': ['escort_captain_1', 'escort_captain_2', 'escort_captain_avian_1', 'escort_captain_raptor_1', 'escort_captain_crust_1', 'escort_captain_lizard_1'],
  'any.bartender_local': ['bartender_local_1', 'bartender_local_2', 'bartender_local_crust_1', 'bartender_local_lizard_1', 'bartender_local_jelly_1', 'bartender_local_avian_1'],
  'any.dock_worker': ['dock_worker_1', 'dock_worker_2', 'dock_worker_crust_1', 'dock_worker_insect_1', 'dock_worker_lizard_1', 'dock_worker_raptor_1'],
};
// Pool faces whose file name does not say their people (the mean pirates): from the manifest's species map.
Object.assign(KEY_SPECIES, {'pir_low_mean_2':'raptor', 'pir_low_mean_3':'crust', 'pir_low_mean_4':'lizard', 'pir_low_mean_5':'insect', 'pir_low_mean_7':'avian', 'pir_low_mean_8':'jelly', 'pir_low_mean_9':'insect', 'pir_low_mean_10':'lizard', 'pir_low_mean_11':'avian', 'pir_low_mean_12':'jelly', 'pir_captain_mean_4':'raptor', 'pir_captain_mean_5':'raptor', 'pir_captain_mean_6':'crust', 'pir_captain_mean_7':'lizard', 'pir_captain_mean_8':'lizard', 'pir_captain_mean_9':'insect', 'pir_captain_mean_10':'insect', 'pir_captain_mean_11':'avian', 'pir_captain_mean_12':'avian', 'pir_captain_mean_13':'jelly', 'pir_captain_mean_14':'jelly', 'pir_warlord_mean_1':'crust', 'pir_warlord_mean_2':'raptor', 'pir_warlord_mean_3':'insect', 'pir_warlord_mean_5':'lizard', 'pir_warlord_mean_6':'avian', 'pir_warlord_mean_7':'crust', 'pir_warlord_mean_8':'crust', 'pir_warlord_mean_9':'raptor', 'pir_warlord_mean_10':'jelly'});
const hashS = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function pickBy(rule, c) {
  if (!rule || Array.isArray(rule) || typeof rule === 'string') return rule;
  for (const f of [].concat(rule.by || [])) { const key = has(c[f]) ? String(c[f]) : null; if (key && rule[key] !== undefined) return rule[key]; }
  return rule._;
}
// A crowd speaker's id is 'crowd:<gov>.<role>:<n>', or 'crowd:<gov>.<role>:<n>:<species>' when the caller said which people
// they are (ctx.species). Face, name and lines all follow the people: the face from that people's faces in the role's pool
// (else the same role under any flag, else any of that people's pool faces), the name from that people's own pool.
const CROWD_ID = /^crowd:([a-z]+)\.([a-z_]+):([^:]+)(?::([a-z]+))?$/;
const roleOf = key => String(key || '').split('.').slice(1).join('.');
function faceFor(id, poolKey, species) {
  const pool = POOLS[poolKey] || [];
  if (!SPECIES[species]) { if (pool.length) return pool[hashS(id) % pool.length]; const any = Object.keys(POOLS).filter(k => roleOf(k) === roleOf(poolKey)).flatMap(k => POOLS[k]); return any.length ? any[hashS(id) % any.length] : null; }
  for (const list of [pool, Object.keys(POOLS).filter(k => roleOf(k) === roleOf(poolKey)).flatMap(k => POOLS[k]), Object.values(POOLS).flat()]) {
    const f = [...new Set(list)].filter(k => speciesOfKey(k) === species); if (f.length) return f[hashS(id) % f.length]; }
  return null;
}
// The painting for a speaker id: a named person's own, or one from their role's pool (always the same one).
export function portraitFor(id) {
  const p = PEOPLE[id]; if (p && p.portrait) return p.portrait;
  if (p) { const pool = POOLS[p.pool]; return pool && pool.length ? pool[hashS(id) % pool.length] : null; }
  const m = CROWD_ID.exec(String(id || '')); if (!m) return null;
  return faceFor(m[4] ? `crowd:${m[1]}.${m[2]}:${m[3]}` : String(id), `${m[1]}.${m[2]}`, SPECIES[m[4]] ? m[4] : null);
}
function person(id) {
  const p = PEOPLE[id];
  if (p) return { id, name: p.name, gov: p.gov, role: p.role, portrait: portraitFor(id), species: speciesOf(id), tier: p.tier || null, arch: p.arch || null, ship: p.ship || null };
  const m = CROWD_ID.exec(String(id || '')); if (!m) return null;
  const base = `crowd:${m[1]}.${m[2]}:${m[3]}`, r = rngFrom(hashS(base)), manner = MANNERS[Math.floor(r() * MANNERS.length)], taken = new Set(Object.values(PEOPLE).map(x => x.name));
  const face = portraitFor(id), species = SPECIES[m[4]] ? m[4] : face ? speciesOfKey(face) : 'human', gov = m[1] === 'any' ? 'none' : m[1];
  const pick = () => (species && species !== 'human' ? speciesName(species, r) : personName(gov, r));
  let name = pick(); for (let i = 0; i < 6 && taken.has(name); i++) name = pick();
  return { id, name, gov: m[1], role: m[2], portrait: face, species: species || null, manner, crowd: true };
}
// The same crowd member, dealt as one of `species` (their name and face follow; the id remembers it).
const asPeople = (id, species) => { const m = CROWD_ID.exec(String(id || '')); return m && SPECIES[species] ? person(`crowd:${m[1]}.${m[2]}:${m[3]}:${species}`) : null; };
// Kinds a crowd member may say although the kind names nobody: the barks, the maydays and the hails a ship sends.
// The sim passes the ship's seed (or who) and its people, so the line comes with a face and a name of that people.
const CROWD_KINDS = /^(call\.|combat\.(mayday|assist|lastwords|panic|wingman|taunt)$|hail\.(surrender|thanks\.))/;
const NO_CROWD = new Set(['call.boss', 'call.boss1', 'call.boss2', 'call.boss3', 'call.escortkill', 'call.friend', 'call.nemesis']);
const LAW_ROLE = { fed: 'fed.patrol', reb: 'reb.militia', aur: 'aur.officer', none: 'none.mercenary', kes: 'kes.patrol', ool: 'ool.patrol', rha: 'rha.patrol', tol: 'tol.patrol' };
const MERCHANT_KINDS = /^(combat\.mayday|call\.(thanks|dumped|relief|scavenge|favour)|hail\.thanks\.)/;
const LAW_KINDS = /^(call\.(respond|backup|backuphere|cavalry|stray)|combat\.assist)$/;
function crowdRoleFor(kind, c) {
  const g = c.gov;
  if (g === 'pir') { const t = +c.tier || 1; return t >= 5 ? 'pir.warlord' : t >= 3 ? 'pir.captain' : 'pir.low'; }
  if (/^hail\.thanks\./.test(kind) && (c.role === 'patrol' || c.role === 'militia')) return LAW_ROLE[g] || (c.role === 'militia' ? 'reb.militia' : 'fed.patrol');
  if (MERCHANT_KINDS.test(kind)) return g === 'reb' ? 'reb.trader' : g === 'none' ? 'none.trader' : 'any.merchant';
  if (/^hail\.surrender/.test(kind)) return 'pir.low';
  return LAW_ROLE[g] || (LAW_KINDS.test(kind) ? 'none.mercenary' : g ? 'none.mercenary' : 'none.mercenary');
}
// Kinds that belong to one people: only they say these lines (a Tolm crew strips, an Oolan ship shocks).
const KIND_SPECIES = { 'call.shock': 'jelly', 'hail.shock': 'jelly', 'call.pack': 'raptor', 'hail.pack': 'raptor', 'call.strip': 'crust', 'call.salvage': 'crust', 'hail.strip': 'crust',
  'call.tow': 'avian', 'call.nest': 'avian', 'hail.nest': 'avian', 'call.swarm': 'insect', 'hail.swarm': 'insect', 'call.buyoff': 'human', 'hail.buyoff': 'human', 'call.betray': 'human', 'hail.betray': 'human', 'call.bribe': 'human', 'hail.bribe': 'human' };
// Who is speaking. ctx.who names them outright; ctx.seed (or ctx.id) makes the draw stable, so the same
// ship is the same person every time; ctx.dead lists ids that are gone for this galaxy.
// Returns { id, name, gov, role, portrait, ... } or null when the kind has no speaker (the log, a description).
export function speaker(kind, ctx, rng) {
  const c = derive(ctx);
  // a rival or a nemesis is one of the cast under the name the sim gave that ship
  const named1 = sp => (sp && PEOPLE[sp.id] && PEOPLE[sp.id].role === 'rival' && has(c.rival) ? { ...sp, name: String(c.rival), portrait: RIVAL_FACE[String(c.rival).replace(/^Captain\s+/i, '').trim()] || sp.portrait } : sp && PEOPLE[sp.id] && PEOPLE[sp.id].role === 'nemesis' && has(c.name) ? { ...sp, name: String(c.name) } : sp);
  if (!SPECIES[c.species] && KIND_SPECIES[kind]) c.species = KIND_SPECIES[kind];   // a kind that belongs to one people
  const closed = WHO[kind] && WHO[kind].only && ![].concat(pickBy(WHO[kind].who, c) || []).includes(c.who);   // a kind only its listed people may say
  if (has(c.who) && !closed) { let p = person(c.who); if (p && p.crowd && SPECIES[c.species] && p.species !== c.species) p = asPeople(c.who, c.species) || p; if (p) return named1(isMean(c) && p.crowd ? { ...p, manner: 'mean' } : p); }
  const anyone = !NO_CROWD.has(kind) && CROWD_KINDS.test(kind) && (has(c.seed) || has(c.id) || SPECIES[c.species]);   // a ship the sim named: someone aboard says it
  const w = WHO[kind] || (isMean(c) && MEAN[kind] ? { crowd: 'pir.low' } : anyone ? { named: 0 } : null); if (!w) return null;
  const seed = has(c.seed) ? c.seed : has(c.id) ? c.id : w.seedBy && has(c[w.seedBy]) ? c[w.seedBy] : null;
  const r = seed !== null ? rngFrom(hashS('who:' + seed)) : (rng || Math.random);
  if (!SPECIES[c.species] && w.species) c.species = w.species;   // some hails belong to one people
  const dead = new Set([].concat(c.dead || []));
  const named = (isMean(c) && MEAN[kind] ? [] : [].concat(pickBy(w.who, c) || [])).filter(id => PEOPLE[id] && !dead.has(id) && (w.anyGov || !GOV_WORDS[c.gov] || PEOPLE[id].gov === c.gov || PEOPLE[id].gov === 'any'));
  if (SPECIES[c.species]) for (let i = named.length - 1; i >= 0; i--) if (speciesOf(named[i]) !== c.species) named.splice(i, 1);   // the sim said which people: a named person of another one is not them
  const role = pickBy(w.crowd, c) || (isMean(c) && MEAN[kind] ? 'pir.low' : null) || (anyone ? crowdRoleFor(kind, c) : null), share = w.named === undefined ? 0.6 : w.named, roll = r();
  if (named.length && (roll < share || w.named === 1)) return named1(person(named[Math.min(named.length - 1, Math.floor(r() * named.length))]));
  let sp = role ? person(`crowd:${role}:${Math.floor(r() * 65536)}`) : null;
  if (sp && !sp.species && !SPECIES[c.species]) sp = { ...sp, species: null };
  if (sp && SPECIES[c.species] && sp.species !== c.species) sp = asPeople(sp.id, c.species) || sp;   // the sim said which people: face and name follow
  return sp && isMean(c) ? { ...sp, manner: 'mean' } : sp;
}
function fresh(pool, c, skip) { const ok = pool.filter(t => fillable(t, c)).map(t => cap(fill(t, c))); return ok.filter(s => !skip.has(s)); }
const crowdPool = (k, manner, species) => (Array.isArray(k) ? k : [...(species && species !== 'human' ? k[species] || [] : []), ...(k[manner] || []), ...(k._ || [])]);
// The pools that come before everything else: a mean pirate's, and what history gives (seven times in ten, so an old
// acquaintance still says ordinary things as well).
function firstPools(kind, c, rng, ids) {
  const out = [];
  if (isMean(c) && MEAN[kind]) { const m = MEAN[kind], trade = c.trade === 'fanatic' ? 'preacher' : c.trade, own = Array.isArray(m) ? [] : [...(m[trade] || []), ...(c.species !== 'human' ? m[c.species] || [] : [])];
    if (own.length && (rng || Math.random)() < 0.6) out.push(own);   // a trade's or a people's own line, more often than not
    out.push(Array.isArray(m) ? m : [...own, ...(m._ || [])]); }
  const keys = metKeys(c);
  if (keys.length && !isMean(c)) { const hist = []; for (const id of ids) { const m = id && MET[id] && MET[id][kind]; if (m) for (const key of keys) hist.push(...(m[key] || [])); if (hist.length) break; }
    if (hist.length && (rng || Math.random)() < (keys.includes('first') ? 0.5 : 0.7)) out.push(hist); }
  return out;
}
// The sim's word for a pirate's state of mind picks the crowd's manner, when it gives one.
const MOOD_MANNER = { cocky: 'cheery', wary: 'nervous', desperate: 'weary', polite: 'cheery', defiant: 'gruff', frightened: 'nervous' };
// The pools a kind offers this ctx, most particular first, never another selector's (a Colonial line in Federation space).
function ownPools(k, c) { const a = poolsFor(k, c); return Array.isArray(k) ? a : a.length > 1 ? a.slice(0, -1) : a; }
// A people's own pool for a kind (SPL, below), and what a speaker of `species` may not say: another people's own kind.
const peoplePool = (kind, species) => (SPL[kind] && SPECIES[species] && SPL[kind][species]) || [];
const notTheirs = (kind, species) => !!(KIND_SPECIES[kind] && SPECIES[species] && KIND_SPECIES[kind] !== species);
// Labelled kinds (a patron, a tip: 'A Tolm welder: "..."') carry their speaker in the text, so with no people asked for
// every people's lines are in the draw.
const LABELLED = new Set(['bar.patron', 'rumour.talk']);
// One line of `kind` from that speaker: their own, else their people's, their role's, the plain shared pool.
// ctx.not lists lines already shown; when everything has been said, the answer is '' (say nothing).
function poolsBy(id, kind, ctx, rng) {
  const sp = person(id), species = (sp && sp.species) || (ctx && SPECIES[ctx.species] ? ctx.species : null) || 'human';
  const c = derive({ ...(ctx || {}), ...(sp && sp.manner ? { manner: MOOD_MANNER[ctx && ctx.mood] || sp.manner } : {}), species });
  const p = PEOPLE[id], role = p ? p.pool : sp ? `${sp.gov}.${sp.role}` : null, pools = firstPools(kind, c, rng, [id, role, p && p.role === 'rival' ? 'rival' : null]);
  if (p && SAY[id] && SAY[id][kind]) pools.push(...poolsFor(SAY[id][kind], c).slice(0, 2));
  const own = peoplePool(kind, species), early = !p && own.length && (rng || Math.random)() < (species === 'human' ? 0.6 : 0.85);
  if (early) pools.push(own);   // an unnamed speaker mostly talks like their people; a named one has their own lines first
  if (role && CROWD[role] && CROWD[role][kind]) pools.push(crowdPool(CROWD[role][kind], c.manner, sp && sp.crowd ? c.species : null));
  if (own.length && !early) pools.push(own);
  if (K[kind] && !notTheirs(kind, species)) pools.push(...ownPools(K[kind], c));
  return { pools, c };
}
export function lineBy(id, kind, ctx, rng) {
  const { pools, c } = poolsBy(id, kind, ctx, rng);
  return choose(pools, c, new Set([].concat(c.not || [])), kind, rng);
}
// ------------------------------------------------------------------------------------------ memory
// The draw avoids what this kind said lately, whatever the caller passes: the last MEM_N lines of each kind are kept,
// a line still among them is used only when every line that fits has been said, and then the one said longest ago.
// The same request asked again (the same kind, ctx and rng: a panel drawn twice) gets the same answer. forget() clears it;
// ctx.fresh = false draws as if nothing had been said.
const MEM = {}, MEMO = new Map(); let MEM_N = 64, MEM_ON = true;
const memAt = (kind, s) => (MEM[kind] ? MEM[kind].lastIndexOf(s) : -1);
function remember(kind, s) { if (!MEM_ON || !s) return; const a = MEM[kind] || (MEM[kind] = []), i = a.indexOf(s); if (i >= 0) a.splice(i, 1); a.push(s); if (a.length > MEM_N) a.splice(0, a.length - MEM_N); }
export function forget(kind) { if (kind) delete MEM[kind]; else { for (const k of Object.keys(MEM)) delete MEM[k]; MEMO.clear(); } }
export function memory(n) { if (Number.isInteger(n) && n >= 0) MEM_N = n; return { size: MEM_N, kinds: Object.keys(MEM).length, lines: Object.values(MEM).reduce((a, x) => a + x.length, 0) }; }
// The first pool with a line that is neither in ctx.not nor said lately; failing that, the line said longest ago from the
// first pool that has any.
function choose(pools, c, skip, kind, rng) {
  let first = null; const off = !MEM_ON || c.fresh === false;
  for (const pool of pools) { const a = fresh(pool, c, skip); if (!a.length) continue; if (off) return pickOf(a, rng); first = first || a; const unsaid = a.filter(s => memAt(kind, s) < 0); if (unsaid.length) return pickOf(unsaid, rng); }
  if (!first) return '';
  let best = first[0], at = Infinity; for (const s of first) { const i = memAt(kind, s); if (i < at) { at = i; best = s; } }
  return best;
}
// Who reports to the captain: the log, the saga and the ai.* kinds are this one voice. A story designer may make it
// the ship itself (setReporter({ id: 'ship', name: '...', voice: 'I' })); until then it is the first mate, saying "we".
export const REPORTER = { id: 'lowry', name: 'Lowry', voice: 'we' };
export function setReporter(r) { if (r && typeof r === 'object') { if (has(r.id)) REPORTER.id = String(r.id); if (has(r.name)) REPORTER.name = String(r.name); if (r.voice === 'I' || r.voice === 'we') REPORTER.voice = r.voice; } return REPORTER; }
const REPORT_KIND = /^(log|saga|ai|muse|reply|renown|nemesis\.risen|escort\.(loss|hired|unpaid)|hail\.prize)/;
const LOWRY_ONLY = /lamp lit in the hold|ledger with me|on my cuff|I've noted|crossed the name out|pencilling it|I crossed it out|Mine has a bird|Lowry has had the watch/;
const I_FORMS = [[/\bWe're\b/g, "I'm"], [/\bwe're\b/g, "I'm"], [/\b[Ww]e've\b/g, "I've"], [/\b[Ww]e'll\b/g, "I'll"], [/\b[Ww]e'd\b/g, "I'd"], [/\b[Ww]e were\b/g, 'I was'], [/\b[Ww]e weren't\b/g, "I wasn't"], [/\b[Ww]e are\b/g, 'I am'], [/\b[Ww]e aren't\b/g, "I'm not"],
  [/\b[Ww]e\b/g, 'I'], [/\bUs\b/g, 'Me'], [/\bus\b/g, 'me'], [/\bOurs\b/g, 'Mine'], [/\bours\b/g, 'mine'], [/\bOur\b/g, 'My'], [/\bour\b/g, 'my'], [/\bourselves\b/g, 'myself']];
// A report line in the reporter's voice: "we" as written, or turned to "I" outside anything quoted.
function reported(kind, text) {
  if (!text || REPORTER.voice !== 'I' || !REPORT_KIND.test(kind)) return text;
  return text.split(/("[^"]*")/).map((part, i) => (i % 2 ? part : I_FORMS.reduce((s, [re, to]) => s.replace(re, to), part))).join('');
}
let LAST = null;
// A line and who said it. line() is this without the speaker, for callers that do not ask.
function drawLine(kind, ctx, rng) {
  const sp = speaker(kind, ctx, rng);
  let text = sp ? lineBy(sp.id, kind, ctx, rng) : '';
  const c = derive(ctx), skip = new Set([].concat(c.not || [])), species = sp ? sp.species : SPECIES[c.species] ? c.species : KIND_SPECIES[kind] || null;
  // nobody named: a mean or remembered line first, then the people's own (when the caller says which), then the shared pool
  const alone = () => { const pools = firstPools(kind, c, rng, []), own = peoplePool(kind, species);
    if (own.length) pools.push(own); else if (LABELLED.has(kind) && !species && SPL[kind] && (rng || Math.random)() < 0.45) pools.push(Object.values(SPL[kind]).flat());
    if (K[kind] && !notTheirs(kind, species)) pools.push(...ownPools(K[kind], c)); return pools; };
  if (!text && !sp) text = choose(alone(), c, skip, kind, rng);
  if (!text && !(ctx && ctx.strict)) {   // everything fitting was in ctx.not: say one of them again rather than nothing
    text = choose(sp ? poolsBy(sp.id, kind, ctx, rng).pools : alone(), c, new Set(), kind, rng);
    if (!text && !species) { const a = eligible(kind, ctx); text = a.length ? pickOf(a, rng) : ''; } }
  if (text && REPORTER.id !== 'lowry' && REPORT_KIND.test(kind) && LOWRY_ONLY.test(text)) { const a = eligible(kind, ctx).filter(s => !LOWRY_ONLY.test(s) && !skip.has(s)); text = a.length ? pickOf(a, rng) : ''; }
  if (!(ctx && ctx.fresh === false)) remember(kind, text);
  return { text: reported(kind, text), speaker: text ? sp : null };
}
const ctxKey = ctx => { if (!ctx || typeof ctx !== 'object') return ''; const o = {}; for (const k of Object.keys(ctx).sort()) if (k !== 'out' && k !== 'not') o[k] = ctx[k]; try { return JSON.stringify(o) + '|' + [].concat(ctx.not || []).length; } catch (e) { return String(Math.random()); } };
export function lineWithSpeaker(kind, ctx, rng) {
  const r0 = (rng || Math.random)(), key = MEM_ON ? `${kind}|${r0}|${ctxKey(ctx)}` : null;
  if (key && MEMO.has(key)) return MEMO.get(key);
  const res = drawLine(kind, ctx, rngFrom(Math.floor(r0 * 4294967296) ^ 0x5bd1e995));
  if (key) { MEMO.set(key, res); if (MEMO.size > 400) MEMO.delete(MEMO.keys().next().value); }
  return res;
}
export function line(kind, ctx, rng) {
  const r = lineWithSpeaker(kind, ctx, rng); LAST = r.speaker;
  if (ctx && ctx.out && typeof ctx.out === 'object') ctx.out.speaker = r.speaker;
  return r.text;
}
// The speaker line() chose on its last call (null for narration).
export function lastSpeaker() { return LAST; }
// "the Veteran Corsair" for a ship, the bare name for a person: what `name` should be.
export function the(s) { s = String(s == null ? '' : s).trim(); return !s ? '' : /^(the|a|an) /i.test(s) ? s : `the ${s}`; }
// Every template of a kind, whoever says it: [{ t, who, role, gov }].
function everyOf(kind) {
  const out = [], k = K[kind], shared = new Set();   // a person's pool may be the shared one (a bartender's): count it once
  if (k) { if (Array.isArray(k)) { shared.add(k); k.forEach(t => out.push({ t })); } else for (const key of Object.keys(k)) if (key !== 'by') { shared.add(k[key]); k[key].forEach(t => out.push({ t, gov: GOV_WORDS[key] ? key : undefined })); } }
  for (const id of Object.keys(SAY)) if (SAY[id][kind] && !shared.has(SAY[id][kind])) allOf(SAY[id][kind]).forEach(t => out.push({ t, who: id, gov: PEOPLE[id] && PEOPLE[id].gov }));
  for (const role of Object.keys(CROWD)) if (CROWD[role][kind]) { const c = CROWD[role][kind]; if (Array.isArray(c)) c.forEach(t => out.push({ t, role, gov: role.split('.')[0] })); else for (const key of Object.keys(c)) c[key].forEach(t => out.push({ t, role, gov: role.split('.')[0], species: SPECIES[key] ? key : undefined })); }
  if (SPL[kind]) for (const sp of Object.keys(SPL[kind])) SPL[kind][sp].forEach(t => out.push({ t, species: sp, people: true, gov: KIND_GOV[kind] }));
  if (MEAN[kind]) { const m = MEAN[kind]; if (Array.isArray(m)) m.forEach(t => out.push({ t, mean: true, gov: 'pir' })); else for (const key of Object.keys(m)) m[key].forEach(t => out.push({ t, mean: true, gov: 'pir', species: SPECIES[key] ? key : undefined })); }
  for (const id of Object.keys(MET)) if (MET[id][kind]) for (const key of Object.keys(MET[id][kind])) MET[id][kind][key].forEach(t => out.push({ t, met: key, who: PEOPLE[id] ? id : undefined, role: PEOPLE[id] ? undefined : id, gov: PEOPLE[id] ? PEOPLE[id].gov : id.split('.')[0] }));
  return out;
}
export function lines(kind, ctx) { const c = derive(ctx); return [...new Set(everyOf(kind).filter(x => fillable(x.t, c)).map(x => cap(fill(x.t, c))))]; }
export function kinds() { return Object.keys(K); }
export function variants(kind) { return everyOf(kind).length; }

// ------------------------------------------------------------------------------------------- names
export const NAMES = {
  people: {
    fed:  { first: ['Alden', 'Cora', 'Desmond', 'Harriet', 'Lucan', 'Mabry', 'Nell', 'Osric', 'Petra', 'Rhett', 'Thea', 'Ulric', 'Vesna', 'Wendel', 'Yara', 'Corin'],
            last:  ['Ashby', 'Carrow', 'Denholm', 'Ferris', 'Garrick', 'Hallam', 'Lorne', 'Penhale', 'Rudd', 'Stroud', 'Tench', 'Verrin', 'Wainscot', 'Orme', 'Kettering', 'Bale'],
            title: ['Lieutenant', 'Commander', 'Inspector', 'Ensign', 'Registrar', 'Sub-Inspector'] },
    reb:  { first: ['Abel', 'Bess', 'Cal', 'Dory', 'Eben', 'Fern', 'Gus', 'Hattie', 'Ike', 'Junia', 'Kit', 'Lem', 'Mose', 'Nan', 'Orrie', 'Tam'],
            last:  ['Hobbs', 'Fallow', 'Reap', 'Thatcher', 'Barrow', 'Tiller', 'Marsh', 'Cotter', 'Gant', 'Harrow', 'Stile', 'Pike', 'Loam', 'Drover', 'Yarrow', 'Furrow'],
            title: ['Speaker', 'Reeve', 'Militia Captain', 'Granger', 'Cousin', 'Deacon'] },
    aur:  { first: ['Cassiane', 'Domitra', 'Elian', 'Faustan', 'Hesper', 'Ioveth', 'Marcellin', 'Octavine', 'Quintane', 'Serapha', 'Tiberine', 'Valens', 'Xanthe', 'Aurel', 'Lucine', 'Severan'],
            last:  ['Ilvane', 'Corvane', 'Mauren', 'Solane', 'Tyrrane', 'Oriel', 'Caldane', 'Hespar', 'Vantis', 'Lysane', 'Drusane', 'Ambrel', 'Sevrane', 'Quellane', 'Maristane', 'Orvane'],
            title: ['Prefect', 'Lector', 'Steward', 'Legate', 'Archivist', 'Under-Archon'] },
    pir:  { first: ['Red', 'Black', 'Gentle', 'Three-Finger', 'Mad', 'Old', 'Lucky', 'Quiet', 'Sister', 'Uncle', 'Smiling', 'Honest', 'Long', 'Little', 'Cousin', 'Dry'],
            last:  ['Cass', 'Dagny', 'Garr', 'Hesk', 'Jory', 'Kell', 'Mags', 'Nox', 'Orla', 'Rusk', 'Sable', 'Tarn', 'Vane', 'Zed', 'Brannoch', 'Tolliver'],
            title: ['Captain', 'Quartermaster', 'Bosun', 'Purser', 'King', 'Mother'] },
    none: { first: ['Anders', 'Bel', 'Corwin', 'Dessa', 'Emeric', 'Flint', 'Greer', 'Halla', 'Ivo', 'Joss', 'Kasimir', 'Lark', 'Maren', 'Nico', 'Odile', 'Pax'],
            last:  ['Dunmore', 'Lowry', 'Crane', 'Sorrel', 'Tallow', 'Brisk', 'Quay', 'Venn', 'Ashe', 'Rook', 'Wray', 'Imber', 'Slate', 'Marrow', 'Hythe', 'Stang'],
            title: ['Harbourmaster', 'Factor', 'Underwriter', 'Broker', 'Assessor', 'Agent'] },
  },
  ships: {
    fed:  ['Resolute', 'Vigilant', 'Steadfast', 'Due Process', 'Good Order', 'Custodian', 'Statute', 'Rectitude', 'Quorum', 'Assize', 'Meridian Dawn', 'Second Reading', 'Proper Channels', 'Standing Order', 'Prudence', 'Fair Copy'],
    reb:  ['Second Harvest', 'Nobody\'s Business', 'Plough On', 'Late Frost', 'Hard Bargain', 'Borrowed Mule', 'Fence Post', 'Stubborn Jenny', 'Rain At Last', 'Good Enough', 'Honest Mistake', 'Cousin\'s Loan', 'Up Before Dawn', 'Mended Twice', 'Long Row', 'Not For Sale'],
    aur:  ['Unanswered Glory', 'Seventh Lamp', 'Patience of the Court', 'Gilded Rebuke', 'Serene Disdain', 'Ancestor\'s Regard', 'Measured Reply', 'The Light Before Yours', 'Inheritance', 'Amber Verdict', 'Lesser Mercy', 'First Among Lamps', 'A Courteous Silence', 'Tithe of Stars', 'Remembered Sun', 'Final Courtesy'],
    pir:  ['Last Chance', 'Widow\'s Share', 'Easy Money', 'Fair Warning', 'Your Loss', 'Finders Keepers', 'Polite Request', 'Second Offer', 'Rude Awakening', 'Glad Tidings', 'Toll Bridge', 'Debt Collector', 'Sudden Inheritance', 'Open Hand', 'Short Straw', 'Kind Regards'],
    none: ['Margin Call', 'Net Thirty', 'Terms and Conditions', 'Sunk Cost', 'Going Concern', 'Paid in Full', 'Best Offer', 'No Refunds', 'Loose Change', 'Cash Only', 'Small Print', 'Even Money', 'Bill of Lading', 'Fair Market', 'Sharp Practice', 'Bearer Bond'],
  },
  bars: {
    fed:  ['The Regulation Arms', 'The Third Copy', 'The Quiet Docket', 'Form and Glass', 'The Meridian Rest', 'The Standing Order', 'The Night Watch', 'The Notary', 'The Off-Duty', 'The Countersign'],
    reb:  ['The Dry Well', 'The Second Harvest', 'Ma Hobbs\'s', 'The Bent Plough', 'The Free House', 'The Rain Barrel', 'The Long Row', 'The Stubborn Mule', 'The Seed Loan', 'The Mended Fence'],
    aur:  ['The Seventh Lamp', 'The Gilded Cup', 'The Petitioner\'s Rest', 'The Courtyard of Small Mercies', 'The Patient Hour', 'The Tithe and Measure', 'The Amber Room', 'The Veil', 'The Lesser Throne', 'The Unlit Lamp'],
    pir:  ['The Widow\'s Share', 'The Last Honest Man', 'The Cut Purse', 'No Questions', 'The Black Ticket', 'The Hanged Auditor', 'The Dead Reckoning', 'The Open Hand', 'The Second Offer', 'The Short Straw'],
    none: ['The Even Split', 'The Harbourmaster\'s Ear', 'Cash on the Counter', 'The Neutral Corner', 'The Bill of Lading', 'The Last Berth', 'The Slack Tide', 'The Counting House', 'The Fair Market', 'The Small Print'],
  },
};
const govKey = g => (NAMES.people[g] ? g : 'none');
export function personName(gov, rng, withTitle) {
  const p = NAMES.people[govKey(gov)], n = `${pickOf(p.first, rng)} ${pickOf(p.last, rng)}`;
  return withTitle ? `${pickOf(p.title, rng)} ${n}` : n;
}
// Names by people, for crowd speakers who are not human (humans keep the names of the government they live under).
// Each people names itself its own way: a Kessin by hive and brood (counted in twelves), an Oolan by a family of long
// soft names, a Mesket by the clutch-family's rock, a Rhask by the pack, a Sirren by the nest, a Tolm by how many shells
// it has grown. None is a joke and none is taken from anywhere.
NAMES.peoples = {
  insect: { first: ['Tavik', 'Ressa', 'Imrit', 'Kettik', 'Sava', 'Orrit', 'Tesska', 'Vix', 'Annit', 'Chessa', 'Pellit', 'Zarit', 'Isket', 'Temmet', 'Kaavi', 'Sorrit'],
            last: ['Orrum', 'Vesk', 'Tallan', 'Imra', 'Ketch', 'Sarrow', 'Dunasse', 'Hollit', 'Mereth', 'Ostra', 'Ashket', 'Brennit'],
            mark: ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], form: 'first last-mark' },
  jelly:  { first: ['Ilua', 'Maoleth', 'Neiru', 'Oweli', 'Lumae', 'Aolin', 'Seyuna', 'Weila', 'Hiraun', 'Ualen', 'Meraoi', 'Ohlune', 'Eiluna', 'Saunei', 'Anwe', 'Liume'],
            last: ['Aumarin', 'Lohai', 'Ewaine', 'Soulen', 'Melaun', 'Ivenna', 'Oruhe', 'Halaime', 'Naveli', 'Ueli', 'Oumara', 'Selaui'], form: 'first last' },
  lizard: { first: ['Ebbo', 'Huma', 'Dace', 'Orra', 'Telo', 'Muska', 'Rasso', 'Abbet', 'Kesse', 'Varo', 'Imma', 'Doro', 'Tavi', 'Sefa', 'Durro', 'Hennet'],
            last: ['Warmstone', 'Highrock', 'Redbank', 'Dryhollow', 'Sunward', 'Longshelf', 'Saltpan', 'Kilnrock', 'Flatstone', 'Ochreridge', 'Cinderhill', 'Southwall'], form: 'first last' },
  raptor: { first: ['Kasra', 'Tyrr', 'Vesh', 'Dakko', 'Irrin', 'Saru', 'Hekk', 'Joska', 'Rath', 'Teyk', 'Marrak', 'Issa', 'Vrenn', 'Askel', 'Torva', 'Khet'],
            last: ['Karrow', 'Velst', 'Durrak', 'Tiran', 'Orrek', 'Skell', 'Varra', 'Kesh', 'Rhoun', 'Tarvek', 'Ulla', 'Grath'], form: 'first of last' },
  avian:  { first: ['Seriel', 'Tiveth', 'Amiane', 'Lirrel', 'Ithane', 'Ilsiane', 'Corisse', 'Evrin', 'Tamsine', 'Siona', 'Lissel', 'Avreth', 'Merien', 'Cellis', 'Ivrene', 'Quiren'],
            last: ['Highreach', 'Coldspire', 'Ashperch', 'Tallreed', 'Windhollow', 'Greyspire', 'Southcliff', 'Longwatch', 'Saltcliff', 'Highcrown', 'Mistperch', 'Stormreach'], form: 'first last' },
  crust:  { first: ['Brok', 'Hagg', 'Dunt', 'Krell', 'Tarr', 'Skarn', 'Bodd', 'Thrum', 'Garra', 'Stob', 'Venk', 'Oggat', 'Dross', 'Korl', 'Mabb', 'Grell'],
            mark: ['Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'], form: 'first mark-Shell' },
};
// A name of that people ('Tavik Orrum-Nine', 'Neiru Aumarin', 'Dakko of Karrow', 'Brok Ninth-Shell'). A human, or an
// unknown people, gets a name of the government `gov` (personName).
export function speciesName(species, rng, gov) {
  const p = NAMES.peoples[species]; if (!p) return personName(gov, rng);
  const first = pickOf(p.first, rng), last = p.last ? pickOf(p.last, rng) : '', mark = p.mark ? pickOf(p.mark, rng) : '';
  return p.form.replace('first', first).replace('last', last).replace('mark', mark);
}
// Which people's pool a name comes from: a SPECIES key, 'human' for a name from a government's pool, or null.
export function namePeople(name) {
  const n = String(name || '').replace(/^(Lieutenant|Commander|Inspector|Ensign|Registrar|Sub-Inspector|Speaker|Reeve|Militia Captain|Granger|Cousin|Deacon|Prefect|Lector|Steward|Legate|Archivist|Under-Archon|Captain|Quartermaster|Bosun|Purser|King|Mother|Harbourmaster|Factor|Underwriter|Broker|Assessor|Agent) /, '');
  for (const [sp, p] of Object.entries(NAMES.peoples)) { const re = new RegExp('^' + p.form.replace('first', `(${p.first.join('|')})`).replace('last', `(${(p.last || []).join('|')})`).replace('mark', `(${(p.mark || []).join('|')})`) + '$'); if (re.test(n)) return sp; }
  for (const m of [n, String(name || '')]) { const [f, l, x] = m.split(' '); if (!x && Object.values(NAMES.people).some(p => p.first.includes(f)) && Object.values(NAMES.people).some(p => p.last.includes(l))) return 'human'; }
  return null;
}
export function shipName(gov, rng) { return pickOf(NAMES.ships[govKey(gov)], rng); }
export function barName(gov, rng) { return pickOf(NAMES.bars[govKey(gov)], rng); }

// -------------------------------------------------------------------------------------------- cast
// People who keep turning up. `lines` are theirs alone; the kinds named in `kinds` are theirs too.
export const CAST = {
  bartender: {
    fed:  { id: 'pell', name: 'Mr. Pell', bar: 'The Third Copy', note: 'A retired liner steward who keeps every tab in three copies. Fussy, loud, and feeds the gulls on the roof.' },
    reb:  { id: 'hobbs', name: 'Ma Hobbs', bar: 'Ma Hobbs\'s', note: 'Feeds everyone and never sits down. Engaged these six years to a bean hauler.' },
    aur:  { id: 'ilvane', name: 'Steward Ilvane', bar: 'The Seventh Lamp', note: 'A former schoolteacher who cannot bear the lounge\'s quiet, and talks to fill it.' },
    pir:  { id: 'cass', name: 'Three-Finger Cass', bar: 'The Widow\'s Share', note: 'Cooked on a dreadnought for eleven years and bought into the bar with her share. Payment first.' },
    none: { id: 'dunmore', name: 'Dunmore', bar: 'The Even Split', note: 'Charges three credits a word, explains his own jokes, and keeps bees on the roof.' },
  },
  fence: { id: 'tallow', name: 'Nessa Tallow', title: 'the Chandler', note: 'Buys what cannot be sold elsewhere, at half its worth, from a chandlery at whichever haven is nearest.', kinds: ['cast.fence'] },
  inspector: { id: 'prynne', name: 'Inspector Odo Prynne', title: 'Meridian Customs', note: 'There is an Inspector Prynne on every lane. He has always just been transferred, and jumps make him ill.', kinds: ['cast.inspector'] },
  engineer: { id: 'imber', name: 'Chief Imber', note: 'Radek Imber. Never stops for breath, sits on a crate by the reactor, and fishes off the pad at every ocean world.', kinds: ['crew.engineer'] },
  mate: { id: 'lowry', name: 'Lowry', note: 'Dessa Lowry, first mate. Keeps the books and writes the log. A bank teller once, and never in a hurry.', kinds: ['crew.mate'] },
  handler: { id: 'marr', name: 'Commander Ysolde Marr', title: 'Naval Intelligence', note: 'The Federation officer at the start of the first story. She turns up again, later and farther out than she should be able to.' },
  rival: { note: 'One captain per galaxy, flying for the same purse. The name is bound to one of six people: see RIVALS and rival(seed, name).' },
};

// The cast (docs/CAST.md). What the game needs at runtime: who they are, whose space they turn up in,
// which painting is theirs (or which pool stands in until one is drawn), the word they use for a
// stranger, and tags for their quirks. `pool` is also the crowd role whose lines they fall back on.
export const PEOPLE = {
  // the player's ship
  lowry:  { species: 'human', name: 'Lowry', full: 'Dessa Lowry', gov: 'crew', role: 'mate', portrait: 'cast_lowry', address: 'Cap', quirks: ['string in every pocket', 'bird lists', 'sleeps with a lamp lit'] },
  imber:  { species: 'human', name: 'Imber', full: 'Radek Imber', gov: 'crew', role: 'engineer', portrait: 'cast_imber', address: 'Cap', quirks: ['sits on a crate', 'fishes off the pad', 'never pauses'] },
  brisk:  { species: 'human', name: 'Brisk', full: 'Hale Brisk', gov: 'crew', role: 'gunner', portrait: 'cast_brisk', address: 'Registry', quirks: ['mimics officials', 'paints a model of every kill'] },
  joss:   { species: 'crust', name: 'Joss', full: 'Old Joss Quay', gov: 'crew', role: 'cook', portrait: 'cast_joss', address: 'master', quirks: ['says the time', 'lottery tickets', 'weak mint tea', 'knocks twice before entering'] },
  pip:    { species: 'human', name: 'Pip', full: 'Pip Venn', gov: 'crew', role: 'deckhand', portrait: 'cast_pip', address: 'kid', quirks: ['hoards sugar', 'giggles at the wrong moment', 'likes a full hold'] },
  // the rival: the name is bound to a persona in RIVALS, so name, face and voice agree
  rival_sport:    { species: 'human', name: 'Captain Bram Sethi', gov: 'none', role: 'rival', persona: 'sport', arch: 'interceptor', portrait: 'cast_rival_sport', address: 'kid', quirks: ['a dove on the bridge', 'will not be hurried'] },
  rival_ledger:   { species: 'human', name: 'Captain Sabine Oko', gov: 'none', role: 'rival', persona: 'ledger', arch: 'sniper', portrait: 'cast_rival_ledger', address: 'customer', quirks: ['forgets names', 'stories that go nowhere'] },
  rival_showman:  { species: 'human', name: 'Captain Jaro Finch', gov: 'none', role: 'rival', persona: 'showman', arch: 'brawler', portrait: 'cast_rival_showman', address: 'friend', quirks: ['apologises to his ship', 'speaks softly'] },
  rival_veteran:  { species: 'human', name: 'Captain Ilse Varga', gov: 'none', role: 'rival', persona: 'veteran', arch: 'ace', portrait: 'cast_rival_veteran', address: 'boss', quirks: ['loses her pencil', 'knits on watch'] },
  rival_friend:   { species: 'human', name: 'Captain Tomas Reyk', gov: 'none', role: 'rival', persona: 'friend', arch: 'brawler', portrait: 'cast_rival_friend', address: 'visitor', quirks: ['old comic songs', 'likes a wedding'] },
  rival_fatalist: { species: 'human', name: 'Captain Mirel Dance', gov: 'none', role: 'rival', persona: 'fatalist', arch: 'ace', portrait: 'cast_rival_fatalist', address: 'friend', quirks: ['straightens things', 'counts scores'] },
  // bars and back rooms
  pell:        { species: 'human', name: 'Mr. Pell', gov: 'fed', role: 'bartender', portrait: 'cast_pell', address: 'neighbour', quirks: ['sneezes in pad light', 'tabs in three copies', 'gulls'] },
  hobbs:       { species: 'human', name: 'Ma Hobbs', gov: 'reb', role: 'bartender', portrait: 'cast_hobbs', address: 'mate', quirks: ['never sits', 'feeds everyone'] },
  ilvane:      { species: 'human', name: 'Steward Ilvane', gov: 'aur', role: 'bartender', portrait: 'cast_ilvane', address: 'friend', quirks: ['hates the quiet', 'likes red on a hull'] },
  cass:        { species: 'human', name: 'Three-Finger Cass', gov: 'pir', role: 'bartender', portrait: 'cast_cass', address: 'pilot', quirks: ['eats while she talks', 'paper letters'] },
  dunmore:     { species: 'human', name: 'Dunmore', gov: 'none', role: 'bartender', portrait: 'cast_dunmore', address: 'visitor', quirks: ['explains his jokes', 'bees on the roof'] },
  pa_tolliver: { species: 'human', name: 'Pa Tolliver', gov: 'pir', role: 'bartender', portrait: 'cast_pa_tolliver', pool: 'pir.low', address: 'sunshine', quirks: ['two coats', 'chess by post'] },
  tallow:      { species: 'human', name: 'Nessa Tallow', gov: 'pir', role: 'fence', portrait: 'cast_tallow', address: 'sunshine', quirks: ['reads the manifest aloud', 'cannot read a chart'] },
  lark:        { species: 'jelly', name: 'Lark Ashe', gov: 'none', role: 'tipster', portrait: 'cast_lark', pool: 'none.trader', address: 'chief', quirks: ['points with two tendrils', 'a clean white shirt', 'a light that shows a lie'] },
  pax:         { species: 'avian', name: 'Pax Rook', gov: 'none', role: 'courier', portrait: 'cast_pax', pool: 'none.trader', address: 'customer', quirks: ['shuts one eye to aim', 'hates the small cockpit'] },
  // Meridian Federation
  prynne:    { species: 'human', name: 'Inspector Prynne', full: 'Inspector Odo Prynne', gov: 'fed', role: 'customs', pool: 'fed.customs', portrait: 'cast_prynne', address: 'neighbour', quirks: ['sick after every jump', 'a bootlace undone'] },
  tench:     { species: 'human', name: 'Sub-Inspector Tench', full: 'Sub-Inspector Vesna Tench', gov: 'fed', role: 'customs', pool: 'fed.customs', portrait: 'fed_customs_1', address: 'kid', quirks: ['sniffs first', 'a card game waiting'] },
  rudd:      { species: 'human', name: 'Ensign Rudd', full: 'Ensign Alden Rudd', gov: 'fed', role: 'customs', pool: 'fed.customs', portrait: 'fed_customs_2', address: 'stranger', quirks: ['names his tools', 'counts ships cleared'] },
  bale:      { species: 'human', name: 'Commander Bale', full: 'Commander Desmond Bale', gov: 'fed', role: 'patrol', pool: 'fed.patrol', arch: 'capital', portrait: 'fed_patrol_1', address: 'mate', quirks: ['bakes', 'blue running lights'] },
  stroud:    { species: 'human', name: 'Lieutenant Stroud', full: 'Lieutenant Cora Stroud', gov: 'fed', role: 'patrol', pool: 'fed.patrol', arch: 'interceptor', portrait: 'fed_patrol_2', address: 'stranger', quirks: ['never pauses', 'long words by the syllable'] },
  kettering: { species: 'human', name: 'Lieutenant Kettering', full: 'Lieutenant Rhett Kettering', gov: 'fed', role: 'patrol', pool: 'fed.patrol', arch: 'gunner', portrait: 'fed_patrol_3', address: 'friend', quirks: ['notes on his hand', 'hot peppers'] },
  // Free Colonies
  harrow: { species: 'human', name: 'Militia Captain Harrow', full: 'Militia Captain Junia Harrow', gov: 'reb', role: 'militia', pool: 'reb.militia', arch: 'wolf', portrait: 'reb_militia_1', address: 'boss', quirks: ['hates a loud drive', 'short of sleep'] },
  cotter: { species: 'human', name: 'Abel Cotter', gov: 'reb', role: 'militia', pool: 'reb.militia', arch: 'brawler', portrait: 'reb_militia_2', address: 'friend', quirks: ['a mug in his hand', 'asks about fever'] },
  pike:   { species: 'human', name: 'Reeve Pike', full: 'Reeve Mose Pike', gov: 'reb', role: 'militia', pool: 'reb.militia', arch: 'fanatic', portrait: 'reb_militia_3', address: null, quirks: ['uses your ship\'s name', 'wants a bath'] },
  yarrow: { species: 'human', name: 'Bess Yarrow', gov: 'reb', role: 'trader', pool: 'reb.trader', portrait: 'reb_trader_1', ship: 'Late Frost', address: 'Captain', quirks: ['boasts', 'cracks her knuckles before bad news'] },
  loam:   { species: 'human', name: 'Old Eben Loam', gov: 'reb', role: 'trader', pool: 'reb.trader', portrait: 'reb_trader_2', ship: 'Rain At Last', address: 'master', quirks: ['sings at the helm', 'picks lint off you'] },
  // Aurelian Empire
  corvane: { species: 'human', name: 'Prefect Corvane', full: 'Prefect Faustan Corvane', gov: 'aur', role: 'officer', pool: 'aur.officer', arch: 'duellist', portrait: 'aur_officer_1', address: 'my dear', quirks: ['swears like a boy', 'river fish'] },
  solane:  { species: 'human', name: 'Under-Archon Solane', full: 'Under-Archon Domitra Solane', gov: 'aur', role: 'officer', pool: 'aur.officer', arch: 'capital', portrait: 'aur_officer_2', address: 'good captain', quirks: ['no leave in two years', 'a squeaking hinge'] },
  hespar:  { species: 'human', name: 'Legate Hespar', full: 'Legate Marcellin Hespar', gov: 'aur', role: 'officer', pool: 'aur.officer', arch: 'sniper', portrait: 'aur_officer_3', address: null, quirks: ['starts sentences over', 'a tortoise'] },
  ambrel:  { species: 'avian', name: 'Lucine Ambrel', gov: 'aur', role: 'courtier', pool: 'aur.courtier', portrait: 'cast_ambrel', address: 'my dear', quirks: ['draws little maps', 'sour cherries'] },
  // Independents
  kit:      { species: 'lizard', name: 'Kit Sorrel', gov: 'none', role: 'trader', pool: 'none.trader', portrait: 'cast_kit', ship: 'Net Thirty', address: 'Cap', quirks: ['a purple hauler', 'gloves on', 'fills a quiet channel'] },
  crane:    { species: 'human', name: 'Factor Crane', full: 'Factor Emeric Crane', gov: 'none', role: 'trader', pool: 'none.trader', portrait: 'cast_crane', ship: 'Fair Market', address: 'cousin', quirks: ['talks to his ship', 'his father aboard'] },
  wray:     { species: 'human', name: 'Sergeant Wray', full: 'Sergeant Halla Wray', gov: 'none', role: 'mercenary', pool: 'none.mercenary', arch: 'gunner', portrait: 'cast_wray', address: null, quirks: ['drums her fingers', 'likes stripes'] },
  venn:     { species: 'human', name: 'Maren Venn', gov: 'none', role: 'hunter', pool: 'none.mercenary', arch: 'hunter', portrait: 'cast_venn', address: 'pet', quirks: ['says the date', 'laughs at the wrong moment', 'a ship\'s cat'] },
  kray:     { species: 'raptor', name: 'Tobiah Kray', gov: 'none', role: 'hunter', pool: 'none.mercenary', arch: 'hunter', portrait: 'cast_kray', address: 'good captain', quirks: ['polishes his goggles', 'wants a lake house'] },
  penhale:  { species: 'human', name: 'Captain Penhale', full: 'Captain Harriet Penhale', gov: 'any', role: 'merchant', pool: 'any.merchant', portrait: 'cast_penhale', ship: 'Meridian Dawn', address: 'pilot', quirks: ['cannot lower her voice', 'pickled eggs', 'quotes lane law'] },
  thatcher: { species: 'lizard', name: 'Gus Thatcher', gov: 'any', role: 'merchant', pool: 'any.merchant', portrait: 'cast_thatcher', ship: 'Borrowed Mule', address: 'pal', quirks: ['clears his throat', 'a dog aboard', 'hard of hearing'] },
  flint:    { species: 'human', name: 'Harbourmaster Wray', full: 'Harbourmaster Flint Wray', gov: 'any', role: 'official', pool: 'any.official', portrait: 'cast_flint', address: 'outsider', quirks: ['cuts the call', 'believes in forms'] },
  stile:    { species: 'insect', name: 'Tam Stile', gov: 'any', role: 'official', pool: 'any.official', portrait: 'cast_stile', address: 'outsider', quirks: ['counts aloud', 'the deputy clerk', 'turns the lamps down'] },
  belcrane: { species: 'human', name: 'Factor Bel Crane', gov: 'any', role: 'official', pool: 'any.official', portrait: 'cast_belcrane', address: null, quirks: ['sharpens a knife', 'no time'] },
  marsh:    { species: 'lizard', name: 'Dory Marsh', gov: 'none', role: 'escort', pool: 'none.mercenary', arch: 'brawler', portrait: 'cast_marsh', address: 'Number', quirks: ['does voices', 'slow'] },
  verrin:   { species: 'human', name: 'Ulric Verrin', gov: 'none', role: 'escort', pool: 'none.mercenary', arch: 'sniper', portrait: 'cast_verrin', address: 'you there', quirks: ['mutters sums', 'a sixty-year-old boat'] },
  kaz:      { species: 'avian', name: 'Kaz Rook', gov: 'none', role: 'escort', pool: 'none.mercenary', arch: 'interceptor', portrait: 'cast_kaz', address: 'Cap', quirks: ['yawns when frightened', 'feeds the pad crows'] },
  // Outer Rim Pirates
  gib:   { species: 'human', name: 'Gib Tolliver', gov: 'pir', role: 'low', pool: 'pir.low', tier: 1, arch: 'feint', portrait: 'cast_gib', ship: 'Short Straw', boss: 'mags', address: 'Cap', quirks: ['tired of his captain', 'mends clocks', 'goes silent when angry'] },
  mags:  { species: 'human', name: 'Captain Lucky Mags', gov: 'pir', role: 'low', pool: 'pir.low', tier: 1, arch: 'coward', portrait: 'cast_mags', ship: 'Short Straw', address: 'Captain', quirks: ['short of breath', 'hates an unlabelled crate'] },
  nox:   { species: 'avian', name: 'Little Nox', gov: 'pir', role: 'low', pool: 'pir.low', tier: 1, arch: 'gunner', portrait: 'cast_nox', ship: 'Short Straw', boss: 'mags', address: 'master', quirks: ['booms', 'rounds numbers up', 'eats apples'] },
  sable: { species: 'human', name: 'Captain Dry Sable', gov: 'pir', role: 'low', pool: 'pir.low', tier: 2, arch: 'brawler', portrait: 'cast_sable', ship: 'Toll Bridge', address: 'good captain', quirks: ['reads lips', 'four hauls off his pension'] },
  kell:  { species: 'insect', name: 'Captain Honest Kell', gov: 'pir', role: 'captain', pool: 'pir.captain', tier: 3, arch: 'ambusher', portrait: 'cast_kell', ship: 'Polite Request', address: 'mate', quirks: ['rounds down', 'minds mismatched paint', 'writing a book'] },
  dagny: { species: 'human', name: 'Old Dagny', gov: 'pir', role: 'captain', pool: 'pir.captain', tier: 4, arch: 'sniper', portrait: 'cast_dagny', boss: 'vask', address: 'chief', quirks: ['long pauses', 'hard of hearing'] },
  dunn:  { species: 'crust', name: 'Smiling Dunn', gov: 'pir', role: 'captain', pool: 'pir.captain', tier: 4, arch: 'capital', portrait: 'cast_dunn', boss: 'hesk', address: 'visitor', quirks: ['clicks at a price', 'quotes haven law', 'wool socks on four feet', 'aches before a moult'] },
  gnox:  { species: 'avian', name: 'Grandmother Nox', gov: 'pir', role: 'warlord', pool: 'pir.warlord', tier: 5, arch: 'capital', portrait: 'cast_gnox', ship: 'Sudden Inheritance', address: 'friend', quirks: ['one joke', 'asks about your hull'] },
  nem_creditor: { species: 'insect', name: 'the Creditor', gov: 'pir', role: 'nemesis', pool: 'pir.captain', arch: 'nemesis', portrait: 'cast_nem_creditor', address: null, quirks: ['keeps a book of what you cost', 'leaves his drink'] },
  nem_kin:      { species: 'raptor', name: 'the Next of Kin', gov: 'pir', role: 'nemesis', pool: 'pir.low', arch: 'nemesis', portrait: 'cast_nem_kin', address: 'master', quirks: ['talks with a full mouth', 'will not use fire'] },
  // story arcs
  marr:    { species: 'human', name: 'Commander Ysolde Marr', gov: 'fed', role: 'client', portrait: 'cast_marr', address: null, quirks: ['surnames only', 'machine parts', 'counts her straps'] },
  voss:    { species: 'human', name: 'Captain Harlan Voss', gov: 'pir', role: 'boss', arch: 'boss', portrait: 'cast_voss', address: 'kid', quirks: ['a cat aboard', 'chatters'] },
  wick:    { species: 'human', name: 'Wick', gov: 'pir', role: 'passenger', portrait: 'cast_wick', address: 'customer', quirks: ['pencil on the charts', 'loses at cards'] },
  vask:    { species: 'human', name: 'Warlord Kael Vask', gov: 'pir', role: 'boss', arch: 'boss', portrait: 'cast_vask', address: null, quirks: ['keeps bees', 'wants thanks'] },
  dray:    { species: 'human', name: 'Ansel Dray', gov: 'fed', role: 'client', portrait: 'cast_dray', address: null, quirks: ['knocks for luck', 'smoke tea', 'trails off'] },
  corrow:  { species: 'human', name: 'Envoy Lisbet Corrow', gov: 'fed', role: 'client', portrait: 'cast_corrow', address: 'citizen', quirks: ['cold hands', 'sends glasses back'] },
  orrin:   { species: 'human', name: 'Dace Orrin', gov: 'pir', role: 'boss', arch: 'raider', portrait: 'cast_orrin', address: 'citizen', quirks: ['laughs before the end', 'forty crew to feed'] },
  quill:   { species: 'human', name: 'Admiral Sera Quill', gov: 'fed', role: 'boss', arch: 'boss', portrait: 'cast_quill', address: 'skipper', quirks: ['hiccups when it goes well', 'numbers amuse her'] },
  solenne: { species: 'human', name: 'Dr. Imre Solenne', gov: 'none', role: 'client', portrait: 'cast_solenne', address: 'Captain', quirks: ['dried apricots', 'will not be interrupted'] },
  ash:     { species: 'human', name: 'Mother Ash', gov: 'pir', role: 'boss', arch: 'raider', portrait: 'cast_mother_ash', address: 'kid', quirks: ['pats her pockets', 'pressed flowers'] },
  veyl:    { species: 'human', name: 'Archon Veyl', gov: 'aur', role: 'boss', arch: 'boss', portrait: 'cast_veyl', address: 'neighbour', quirks: ['going deaf', 'clean windows'] },
  stang:   { species: 'human', name: 'Odile Stang', gov: 'none', role: 'assayer', portrait: 'cast_stang', address: 'visitor', quirks: ['repeats your last word', 'says "Noted"'] },
  hesk:    { species: 'human', name: 'Toll-King Brannoch Hesk', gov: 'pir', role: 'boss', arch: 'boss', portrait: 'cast_hesk', address: 'boss', quirks: ['very loud', 'was an actor', 'follows a serial'] },
  sorn:    { species: 'human', name: 'Regent Corvin Sorn', gov: 'pir', role: 'boss', arch: 'boss', portrait: 'cast_sorn', address: 'boss', quirks: ['a list he crosses off', 'never fired a gun'] },
  oriel:   { species: 'human', name: 'Lector Serapha Oriel', gov: 'aur', role: 'client', portrait: 'cast_oriel', address: 'you there', quirks: ['holds her breath through jumps', 'counts lamps'] },
  marrow:  { species: 'human', name: 'Snuff Marrow', gov: 'pir', role: 'boss', arch: 'boss', portrait: 'cast_marrow', address: 'Cap', quirks: ['deaf on the left', 'wants to be offered a deal'] },
  // faction strings
  orme:   { species: 'human', name: 'Sub-Registrar Wendel Orme', gov: 'fed', role: 'contact', portrait: 'cast_orme', address: 'master', quirks: ['hums over a file', 'grows marrows'] },
  fallow: { species: 'human', name: 'Speaker Hattie Fallow', gov: 'reb', role: 'contact', portrait: 'cast_fallow', address: 'pet', quirks: ['asks what you fly', 'smells the bowl first'] },
  vantis: { species: 'human', name: 'Legate Tiberine Vantis', gov: 'aur', role: 'contact', portrait: 'cast_vantis', address: 'outsider', quirks: ['whistles on an s', 'assumes you were sent'] },
  hythe:  { species: 'human', name: 'Underwriter Greer Hythe', gov: 'none', role: 'contact', portrait: 'cast_hythe', address: 'kid', quirks: ['insurance jokes', 'says yes to loans'] },
  rusk:   { species: 'human', name: 'Orla Rusk', gov: 'pir', role: 'contact', portrait: 'cast_rusk', address: 'pet', quirks: ['nods while you talk', 'draws every ship'] },
  // narrators
  brant: { species: 'human', name: 'Odalys Brant', gov: 'none', role: 'author', portrait: 'cast_brant', pool: 'none.trader', address: 'master', quirks: ['rates a world by its fishing', 'notices yellow'] },
};

// The rival's manner. A rival's name is bound to one of the six (RIVALS), so the name, the painting
// and the voice always go together; an unknown name draws one from the seed and keeps it for the galaxy.
const PERSONAS = {
  sport:    { label: 'the sportsman',  intro: 'Treats each duel as a fixture, by the same rules every time, and holds no grudge either way.' },
  ledger:   { label: 'the bookkeeper', intro: 'Duels for the money, to pay for a bar. Fights at range and breaks off when the sums turn.' },
  showman:  { label: 'the showman',    intro: 'Loud coat, quiet voice. Wants the duel written up in the port sheets, and fights in close so it can be seen.' },
  veteran:  { label: 'the old hand',   intro: 'Says little, most of it about your flying. Gets on your tail and stays there.' },
  friend:   { label: 'the friend',     intro: 'Glad to see you, and asks after the crew. Duels because there is a boat payment due.' },
  fatalist: { label: 'the fatalist',   intro: 'Is sure the two of you have met before, more often than the score says.' },
};
// Which persona a rival's name belongs to (data.js RIVAL_NAMES; "Captain " in front is ignored).
export const RIVALS = { 'Bram Sethi': 'sport', 'Sabine Oko': 'ledger', 'Jaro Finch': 'showman', 'Ilse Varga': 'veteran', 'Tomas Reyk': 'friend', 'Mirel Dance': 'fatalist', 'Oona Calder': 'veteran', 'Corin Hale': 'showman' };
// Two of the names have a painting of their own.
const RIVAL_FACE = { 'Oona Calder': 'cast_rival_oona_calder', 'Corin Hale': 'cast_rival_corin_hale' };
export function rival(seed, name) {
  const bare = String(name || '').replace(/^Captain\s+/i, '').trim();
  const ids = Object.keys(PERSONAS), r = rngFrom(((seed >>> 0) ^ 0x9e3779b9) >>> 0), drawn = ids[Math.floor(r() * ids.length)];
  const id = RIVALS[String(name || '').replace(/^Captain\s+/i, '').trim()] || drawn;
  return { persona: id, label: PERSONAS[id].label, intro: PERSONAS[id].intro, name: name || null, rivalName: bare || null, id: 'rival_' + id, portrait: RIVAL_FACE[bare] || portraitFor('rival_' + id), species: 'human' };
}

// =========================================================================================== hails
// What the other ship says when it opens the channel. Spoken lines carry their own quote marks.

// Pirates after a toll. Named crews by tier, the crowd behind them, and a plain pool last.
K['hail.tribute'] = [
  `"Cut your drive. Pay the toll and fly on."`,
  `"{amount} and you fly on. Refuse and we take the cargo as well."`,
  `"Heave to, {ship|Captain}. This lane has a toll."`,
  `"Your money or your cargo. We've room aboard for either."`,
  `"Stand to. We want a toll, not a fight."`,
  `"There's a toll on this lane and you're on it. {amount}."`,
];

// A patrol that has seen contraband in the hold.
K['hail.inspect'] = { by: 'gov',
  fed: [
    `"{ship|Vessel}, cut your drive and stand by for inspection."`,
    `"Meridian Customs. Hold your heading, you're selected for search."`,
    `"Customs stop. Don't jettison anything, we log what leaves the hold."`,
    `"Our scan doesn't match your manifest. Stand by to be boarded."`,
  ],
  reb: [
    `"Militia stop. Open the hold and let's have a look."`,
    `"Cut your drive. Scanner's showing something we don't allow in."`,
    `"Colonial militia. We're coming over to check your cargo."`,
    `"Heave to. If the hold matches the manifest you'll be on your way."`,
  ],
  aur: [
    `"Outsider vessel. You will halt and be inspected."`,
    `"You carry something the Court does not permit to leave. Halt."`,
    `"Cease your engines. An officer of the Court will examine the hold."`,
    `"The Empire's lanes are open to you. Its relics are not, so stand by."`,
  ],
  none: [
    `"Harbour militia. Cut your drive, we're assessing your cargo."`,
    `"Routine stop. The harbourmaster charges a fee on what you're carrying."`,
    `"Heave to. We need to see the hold before you dock."`,
  ],
  _: [
    `"Cut your drive and stand by for inspection."`,
    `"Hold your course and prepare to be scanned."`,
    `"This is a customs stop, {ship|Captain}. Stand by."`,
  ],
};

// A patrol collecting on a bad name: no contraband, only fines.
K['hail.fine'] = { by: 'gov',
  fed: [
    `"You have fines outstanding: {amount}, payable now."`,
    `"{ship|Vessel}, your registry is flagged. {amount|A payment now} clears it."`,
    `"Collection notice. {amount} is owed to the Federation and I'm here for it."`,
    `"There's an unpaid balance of {amount} against your registry."`,
  ],
  reb: [
    `"You owe the Colonies {amount}. Pay it and we're square."`,
    `"There's a debt on you out here. {amount|Paying it now} clears it."`,
    `"The militia's owed {amount} off your ship. We'd sooner have the money than the argument."`,
  ],
  aur: [
    `"An offence is recorded against you. {amount|A payment} expunges it."`,
    `"You are in arrears to the Empire by {amount}."`,
    `"A penalty of {amount} stands against you, outsider. Remit it."`,
  ],
  none: [
    `"The harbour board says you owe {amount|a balance}. I only collect."`,
    `"You've a balance of {amount} with the Guild. Settle it and the ports open again."`,
    `"{amount} outstanding at the harbour office, and my fee's already in that."`,
  ],
  _: [
    `"You have fines outstanding. Settle them now."`,
    `"There's a penalty against your registry: {amount}."`,
    `"You're flagged, {ship|Captain}. A payment clears it."`,
  ],
};

// A trader out of fuel.
K['hail.fuel'] = [
  `"Dry tanks and a long way from anywhere. Can you spare a jump's worth of fuel?"`,
  `"We're out of fuel in {system|this system}. One jump's worth would get us to a pad."`,
  `"Any ship: we're stranded without fuel. We can pay a little for a jump's worth."`,
  `"Our scoop failed two systems back and the tanks are empty. Could you spare a jump?"`,
  `"I've a hold of {cargo|goods} going stale and no fuel to move it. One jump's worth, please."`,
  `"We misjudged the last jump and we're coasting. Can you spare some fuel?"`,
];

// A courier with news, and a lead for sale.
K['hail.rumour'] = [
  `"Courier. I've news if you want it, and for {amount} a lead worth having."`,
  `"I carry mail and I hear things between ports. Interested?"`,
  `"News from {system|up the lane}, free. There's also a location I'll sell for {amount}."`,
  `"Courier here. The news costs nothing and the lead costs {amount}."`,
  `"I passed something unclaimed two jumps back. {amount} and I'll tell you where."`,
  `"Want to hear what the lanes are saying? There's a paying part as well."`,
];

// The rival opens the channel. By persona; a first meeting adds an introduction.
K['hail.duel'] = { by: ['persona', 'state'],
  first: [
    `"So you're the one they talk about. I'm {rival|a fellow captain}, and I fly for the same purse you do."`,
    `"We work the same lanes and they aren't wide. I propose we find out whose they are."`,
    `"I've been reading your wake for a week. I think we should settle something early."`,
  ],
  sport: [
    `"Same rules as before: first to strike colours, and no hard feelings after."`,
    `"I make it {wonWord|none} to {lostWord|none}, mine first. Shall we add one?"`,
    `"I've been looking forward to this. You fly a clean line and I'd like to test it."`,
    `"A duel, to struck colours. I'll time it, I've a clock aboard that keeps good time."`,
    `"Well. Here you are again, and I've the afternoon free."`,
    `"Don't rush me. I'm feeding the bird, and then I'm all yours."`,
    `"My crew's laid money on which pass you break on. I've told them the third."`,
    `"By the lamps, kid, you've had work done on that ship. Let's see what it bought you."`,
  ],
  ledger: [
    `"Listen. It's {wonWord|none} to {lostWord|none} by my book, and I want it settled today."`,
    `"A duel on the usual terms. I've set the stake and I don't change it."`,
    `"You're the one with the patched plating. I've costed this and it comes out my way."`,
    `"I don't fight for sport. I've a bar to pay for and you're how I pay for it."`,
    `"Guns up. I'll stand at range and you may come to me."`,
    `"Listen, I'd a commander once who priced every round he fired. He's dead. Anyway, the stake's posted."`,
    `"New turrets, I see. They've cost you more than they'll save you."`,
    `"Colours and a stake, customer. I break off the moment the figures turn, so don't take it personally."`,
  ],
  showman: [
    `"There you are. Come in close, so both ships can be seen."`,
    `"A duel, with a stake. I've had the hull painted for it."`,
    `"It stands at {wonWord|none} to {lostWord|none}. That wants a better ending, and I mean to give it one."`,
    `"I rehearsed something to say and now I've forgotten it, so it's guns."`,
    `"They wrote you up in the port sheets last month. I'd like the next write-up to be mine."`,
    `"To struck colours. I'll fight you where the light's good."`,
    `"I owe on this ship, friend, so I can't afford to lose her."`,
    `"The same stake as last time. I'm told people are watching from the port."`,
  ],
  veteran: [
    `"So. You again. You still turn wide to port."`,
    `"Colours and a stake. You know how it goes."`,
    `"{wonWord|None} to {lostWord|none}. Talk's cheap, so come on."`,
    `"You've new guns. I heard them from two systems off."`,
    `"I've outflown the Navy twice over. I can manage you before supper."`,
    `"I don't say this often: you're worth the fuel."`,
    `"Same terms. Half of what I win goes to a widow, so I mean to win."`,
    `"Where's my pencil. Never mind, it'll turn up. Guns up, boss."`,
  ],
  friend: [
    `"There you are! How's the ship? How's Lowry? Good. Now, about this duel."`,
    `"Thing is, the boat payment's due, so I do have to shoot at you. Same stake?"`,
    `"I was saying to my mate that we never see you. I've brought the money for a duel."`,
    `"New plating, and it suits her. I'll try not to mark it much."`,
    `"{wonWord|None} to {lostWord|none}, I think. Shall we go again?"`,
    `"First to strike colours, and whoever loses buys the other supper. Bank on it."`,
    `"I'd sooner lose to you than beat anyone else out here. I'd sooner win, mind."`,
    `"You know the one about the mate in the barley, visitor? I'll sing it for you after the duel."`,
  ],
  fatalist: [
    `"I knew you'd be here. I couldn't tell you how."`,
    `"It's {wonWord|none} to {lostWord|none} again. I've counted that score before, eh?"`,
    `"We've met more often than the score says. Doesn't it bother you?"`,
    `"The stake's the stake. I don't haggle over it."`,
    `"I'd like to go home after this one, so let's get it done."`,
    `"Your port running light's crooked. It was crooked the last time as well."`,
    `"I've stopped asking why our courses cross. I only bring the money now."`,
    `"Honestly, friend, I think this has been decided already. I'd still like to see it."`,
  ],
  _: [
    `"A duel. To the first struck colours."`,
    `"We fly for the same purse. Let's see who earns it."`,
    `"{rival|A fellow captain} here. You know why I've come."`,
  ],
};
K['hail.duel.stake'] = [
  `{amount} a side, to the first struck colours?`,
  `{amount} each, and the loser strikes. Agreed?`,
  `The stake is {amount}. First to strike colours pays.`,
  `Say {amount} a side.`,
  `{amount} a side, on the usual terms.`,
  `I've put up {amount}. Will you match it?`,
  `A stake on it, to the first struck colours?`,
];

// Boarders hold a disabled ship: Brisk, as prize master, asks what to do with her.
K['hail.prize'] = [
  `{name|The prize} is taken. Sell her, keep her as an escort, or shift your flag to her?`,
  `Boarders report {name|the ship} is ours. What are your orders for her?`,
  `Brisk: "Prize crew to flag. She's ours and she'll fly. Breakers, escort, or do you want her yourself?"`,
  `The {hull|hull} is sound and her crew is in the boats. She's worth {amount|a fair sum} at the breakers.`,
  `Brisk, from {name|the prize}: "Drive and guns are intact. Tell me where to take her."`,
  `She struck when the boarders reached the bridge. A {hull|good hull}, hardly marked inside. Sell, keep or fly her?`,
  `Brisk: "Imber's been through her engine room and says she's sound. Your orders?"`,
  `{name|The prize} is under our guns with our people aboard. {amount|A fair sum} at the breakers, or she joins the line.`,
  `Taken, with her logbook and strongbox. What becomes of {name|the ship}?`,
  `Brisk: "Prize secured, Registry. She'd make a fair escort, if you can stand the wage bill."`,
];

// A beaten ship strikes her colours.
K['hail.surrender'] = { by: 'gov',
  pir: [
    `"We strike! Drive's shot and I've wounded aboard. Take the cargo and let us go."`,
    `"Enough, you've beaten us. The hold's yours if you leave us the ship."`,
    `"Hold your fire, we're done. There's good freight in the hold and it's all yours."`,
    `"Colours down. I've lost two guns and a deckhand and I'm not losing more over this."`,
    `"Quarter. We'll dump the hold and you'll not see us on this lane again."`,
    `"Stop shooting, we've nothing left to shoot back with. Take what we've got."`,
  ],
  fed: [
    `"This vessel can't continue the action. We request terms under the Lane Conventions."`,
    `"Cease fire. We're striking, and your registry has gone in with the report."`,
    `"We yield. Our drive is out and I have casualties to see to."`,
  ],
  reb: [
    `"That's enough. We've families waiting, so we're striking."`,
    `"We give up. Leave us the boat, it belongs to the whole farm."`,
    `"Hold your fire, we're done. There's wounded aboard and we need to get them home."`,
  ],
  aur: [
    `"The Court permits me to yield when the ship can no longer fight, and she can't."`,
    `"We strike. It will be remembered who obliged us to."`,
    `"Cease fire. I am ordered to preserve the crew, and I'm obeying."`,
  ],
  none: [
    `"We yield. Name a figure and let's not waste any more ammunition."`,
    `"Striking. My contract doesn't cover dying for this cargo."`,
    `"Cease fire, we're done. I'll pay the going rate for my own hull."`,
  ],
  _: [
    `"We strike. Take the cargo and leave us the ship."`,
    `"Hold your fire, we're done fighting."`,
    `"Enough. Our colours are down."`,
  ],
};

// A world answers a demand for tribute. Whoever is left holding the comm.
K['hail.planet'] = { by: 'mood',
  defiant: [
    `"{planet|This world} will not pay. Our defence wing is launching."`,
    `"We paid for these guns ourselves and we'll use them. The answer is no."`,
    `"No tribute. Come and take it if you can."`,
    `"You'll have our answer from the fighters."`,
  ],
  frightened: [
    `"We can't pay that. Please reconsider."`,
    `"We've very little here. The militia is going up because we don't know what else to do."`,
    `"Don't do this. We're a small settlement."`,
    `"The council is meeting, and some of them have already launched."`,
  ],
  bargaining: [
    `"{amount|That} a day is steep. Half, and the fighters stay down."`,
    `"Everything has a price, and yours is high. Beat our wing and we'll discuss it."`,
    `"We might come to terms, once our pilots have had their say."`,
    `"Show us you can beat the defence wing, and then name a figure."`,
  ],
  _: [
    `"{planet|This world} will not pay. Our defence fleet is launching."`,
    `"You demand tribute of us. Our answer is on its way up."`,
    `"We've heard your terms. The wing is launching."`,
  ],
};

// =========================================================================== answers to the answers
// What happened after the answer. The log's plain "we"; a named pirate adds a word when the sim says who it was.
K['reply.tribute.pay'] = [
  `Paid {name|the pirates} {amount|the toll} to pass. They held fire and stood off.`,
  `{amount|The toll} went across to {name|the pirates} and their guns swung away.`,
  `We paid the toll: {amount|more than we wanted}. The cargo is untouched.`,
  `Toll paid to {name|the pirates}. It cost less than the repairs would have.`,
  `{name|The pirates} took {amount|the money} and let us through.`,
  `Paid {amount|the toll}. It goes in the book under lane costs.`,
  `We paid {name|them} and kept the hold. On to the next port.`,
  `{amount|A toll} to {name|a pirate} for the lane. We should make it back on this cargo.`,
];
K['reply.tribute.fight'] = [
  `We answered {name|the pirates} with the guns.`,
  `No toll. We opened fire on {name|them} before the timer ran out.`,
  `Refused {name|the pirates} their {amount|toll} and went to action stations.`,
  `We kept the {amount|money} and turned to fight {name|them}.`,
  `Guns out against {name|the pirates}. The toll stays in the purse.`,
  `{name|The pirates} asked for {amount|a toll} and got a broadside.`,
  `We said no to {name|the pirates} and ran the turrets out.`,
];
K['reply.tribute.refuse'] = [
  `No toll for {name|the pirates}. We ran for the jump point with them behind us.`,
  `We refused and burned for open space. {name|The pirates} gave chase.`,
  `Declined to pay {name|them}. Full drive, with the guns firing astern.`,
  `We didn't pay and we didn't stay. {name|The pirates} are following.`,
  `Refused the toll and ran. The drive is past its mark.`,
  `We turned away from {name|the pirates} without paying. They've lit their drives.`,
];
K['reply.inspect.submit'] = [
  `We submitted to the search. They took the contraband and wrote out a fine.`,
  `Searched. The restricted cargo is gone and the fine is in the book.`,
  `They went through the hold and found it, so we've lost that cargo.`,
  `We let them board. It cost the cargo, a fine and some standing.`,
  `Inspection over. The hold is lighter by everything they don't allow.`,
];
K['reply.inspect.bribe.ok'] = [
  `Paid {name|the officer} {amount} and the search found nothing.`,
  `{amount} to {name|the officer}. The scanner was logged as faulty.`,
  `The bribe was taken. {name|The patrol} waved us on with the hold untouched.`,
  `{name|The officer} took {amount} and wrote "machine parts" on the report.`,
  `It cost {amount}, and the cargo is still ours.`,
];
K['reply.inspect.bribe.fail'] = [
  `{name|The officer} took the {amount} and booked us anyway.`,
  `The bribe didn't work. {name|The officer} kept the money and seized the cargo.`,
  `We offered {amount}. It went into the report as evidence.`,
  `{name|The officer} wasn't for sale. We're out {amount} and the cargo as well.`,
];
K['reply.inspect.run'] = [
  `Ran from {name|the patrol}'s inspection. {govName|The law} will hold it against us.`,
  `We refused the search and lit the drive. It's on our registry now.`,
  `No inspection. We ran, and {govShort|the patrol} logged us as evading.`,
  `We broke away from {name|the patrol} with the hold still shut. Our standing with {govShort|them} drops for it.`,
];
K['reply.fine.pay'] = [
  `Fine paid: {amount}. The patrol let us go on.`,
  `{amount} to {govName|the authorities}. The flag on our registry comes down a grade.`,
  `We settled the fine and got a receipt for it.`,
  `Paid {amount} in fines. We're clear with {govShort|them} for now.`,
];
K['reply.fuel.give'] = [
  `Passed a jump's worth of fuel to {name|the hauler}. Her master sent {amount|his thanks}.`,
  `We gave {name|them} fuel for one jump. They paid {amount|what they could}.`,
  `Fuel transferred to {name|the stranded ship}. She's under way for the jump point.`,
  `Topped off {name|the hauler} from our tanks. {amount|A little money} came back across.`,
  `{name|The hauler} has fuel now and we have {amount|their thanks}.`,
  `We spared the fuel. {name|The hauler} flashed her lights and left for {planet|port}.`,
];
K['reply.fuel.refuse'] = [
  `Left {name|the hauler} adrift. A patrol may find them.`,
  `We kept our fuel and flew on past {name|them}.`,
  `We had no fuel to spare for {name|the hauler} and went on.`,
  `Passed {name|the stranded ship} by.`,
];
K['reply.rumour.listen'] = [
  `Took the courier's news. It was nothing we couldn't have heard at a bar.`,
  `We listened to the free part and let the rest go.`,
  `Heard the courier out. The chart has a new note on it.`,
  `The courier's news is logged.`,
];
K['reply.rumour.pay'] = [
  `Paid the courier {amount} for a lead in {system|a system nearby}.`,
  `{amount} to the courier. The lead points at {system|a system off our course}.`,
  `Bought the location for {amount}. It's marked on the chart.`,
  `We paid for the lead. Course note: {system|a new system}.`,
];
K['reply.rumour.ignore'] = [
  `Waved the courier off.`,
  `We didn't want the news, and the courier flew on.`,
  `No time for couriers today.`,
  `Let the courier pass without answering.`,
];
K['reply.duel.accept'] = [
  `Accepted {rival|the challenge}: {amount|a stake} a side, to the first struck colours.`,
  `The stake is posted. First to strike pays.`,
  `We took {rival|the rival}'s challenge for {amount|the stake}.`,
  `Duel accepted. Escorts are standing off.`,
];
K['reply.duel.decline'] = { by: 'persona',
  sport: [`Declined. {rival|The rival}: "A postponement, then. I'll keep the fixture open."`, `Declined. {rival|The rival}: "Well. Another day, and I'll bring the same stake."`],
  ledger: [`Declined. {rival|The rival}: "Noted. The stake goes up next time."`, `Declined. {rival|The rival}: "Lovely. That's an afternoon's fuel wasted."`],
  showman: [`Declined. {rival|The rival}: "A pity. I'd had her painted."`, `Declined. {rival|The rival}: "Then I'll come back when you're ready, friend."`],
  veteran: [`Declined. {rival|The rival}: "Another day."`, `Declined. {rival|The rival}: "Come off it. Fine, keep your guns warm."`],
  friend: [`Declined. {rival|The rival}: "You're busy, of course. Next time. My love to the crew."`, `Declined. {rival|The rival}: "Then fly safe. I'd hate anyone else to get you first."`],
  fatalist: [`Declined. {rival|The rival}: "You'll accept the next one. You did before."`, `Declined. {rival|The rival}: "Not today, then. I'll find you again, I always do."`],
  _: [`Declined {rival|the rival}'s challenge.`, `We declined. {rival|The rival} dipped a wing and left.`, `No duel today. {rival|The rival} went on.`],
};
K['reply.duel.won'] = { by: 'persona',
  sport: [`{rival|The rival} struck and paid {amount|the stake}: "Well flown. Same time next month?" The stake is ours: {amount|paid}.`, `{rival|The rival} struck and saluted. "I clipped my own drive on the turn. By the lamps, that's funny."`],
  ledger: [`{rival|The rival} struck and paid {amount|the stake}: "The stake's transferred. I'll be going over my figures."`, `{rival|The rival} struck and paid {amount|the stake}: "Lovely. The new boots can wait another month."`],
  showman: [`{rival|The rival} struck and paid {amount|the stake}: "That was the better ending, and it was yours."`, `{rival|The rival} struck and paid {amount|the stake}: "I had a house with a music room once. Take the stake, friend."`],
  veteran: [`{rival|The rival} struck and paid {amount|the stake}: "Good. You've fixed the port turn."`, `{rival|The rival} struck and paid {amount|the stake}: "Come off it, that was luck. Well flown, though."`],
  friend: [`{rival|The rival} struck, laughing and paid {amount|the stake}: "You were very good. Here's your money, and supper's on you."`, `{rival|The rival} struck and paid {amount|the stake}: "That's the boat payment gone. It was worth it to watch you fly."`],
  fatalist: [`{rival|The rival} struck and paid {amount|the stake}: "Yes. I thought it went that way."`, `{rival|The rival} struck and paid {amount|the stake}: "I remember this one. I think I lose the next as well."`],
  _: [`{rival|The rival} struck colours. The stake is ours: {amount|paid}.`, `The other ship's colours came down. {amount|The stake} to the purse.`, `We won the duel with {rival|the rival}.`],
};
K['reply.duel.lost'] = { by: 'persona',
  sport: [`We struck and paid {amount|the stake}. {rival|The rival}: "Hard luck. You made me work for it."`, `We struck and paid {amount|the stake}. {rival|The rival}: "Good match. That's the first time this month anybody's owed me."`],
  ledger: [`We struck and paid {amount|the stake}. {rival|The rival}: "Payment received. It came out as I costed it."`, `We struck. {rival|The rival} sent an itemised receipt for {amount|the stake}.`],
  showman: [`We struck and paid {amount|the stake}. {rival|The rival}: "Thank you. You made it look close."`, `We struck. {rival|The rival} flew one slow pass in front of the port before leaving, {amount|the stake} richer.`],
  veteran: [`We struck and paid {amount|the stake}. {rival|The rival}: "Port turn. I told you."`, `We struck and paid {amount|the stake}. {rival|The rival}: "Half of that goes to a widow. Thanks, boss."`],
  friend: [`We struck and paid {amount|the stake}. {rival|The rival}: "Bad luck. You nearly had me on the second pass, truly."`, `We struck and paid {amount|the stake}. {rival|The rival}: "I'll send a receipt, signed properly. Come to my cousin's wedding."`],
  fatalist: [`We struck and paid {amount|the stake}. {rival|The rival}: "The same as before. Thank you for the stake."`, `We struck. {rival|The rival} sounded no happier about it than we were, and took {amount|the stake}.`],
  _: [`We struck our colours to {rival|the rival}. {amount|The stake} lost.`, `Colours down. The stake went across.`, `We lost the duel with {rival|the rival}.`],
};
K['reply.prize.sell'] = [
  `A prize crew took {name|the prize} to the breakers: {amount|paid}.`,
  `Sold {name|the prize} for scrap and parts, {amount|a fair price}.`,
  `{name|The prize} went to the breakers. {amount|The money} is in the book.`,
  `Sold to the breakers. Imber took her coolant pump first.`,
  `{amount|A fair price} for the hull. The breakers didn't ask where she came from.`,
  `The prize is paid off at {amount|a fair price}. The boarders get their shares tonight.`,
  `{name|The prize} is sold.`,
];
K['reply.prize.escort'] = [
  `{name|The prize} joins the fleet under a prize crew.`,
  `She flies with us now. Her old crew went off in the boats.`,
  `{name|The prize} has taken station off our quarter. Pip is painting out her old marks.`,
  `Kept as an escort. Her prize crew wants {amount|the going rate} a day.`,
  `New colours, same guns. {name|The prize} falls in astern.`,
  `{name|The prize} is on the fleet list, and on the wage bill.`,
  `Brisk: "Prize crew's aboard. She handles badly, but she's ours."`,
];
K['reply.prize.flagship'] = [
  `Flag shifted to the {hull|prize}.`,
  `We've moved aboard the {hull|new ship}. The old flagship joins the fleet.`,
  `The {hull|prize} is the flagship now. Imber has walked her engine room twice and passed her.`,
  `New flagship. The crew carried the old ship's bell across.`,
  `She's ours from bridge to keel. The last owner's accounts were still in the desk.`,
  `We've taken the {hull|prize} as our own ship.`,
  `The flag is up over a {hull|hull} we didn't pay for.`,
];
K['reply.surrender.accept'] = [
  `We took the cargo and let them limp off.`,
  `Accepted their surrender. The cargo came across and they went on their way.`,
  `Quarter given. Their hold is in ours now.`,
  `We let them strike and took what they carried.`,
  `They struck and we let them. Cargo aboard, and no more shots fired.`,
];
K['reply.surrender.refuse'] = [
  `No quarter given. The fight goes on.`,
  `We refused the surrender and kept firing.`,
  `They asked to strike and we said no.`,
  `Surrender refused. They've turned to fight with what they have left.`,
  `They offered to strike. We kept firing.`,
  `We didn't take their surrender. They're fighting on.`,
  `They asked for quarter and didn't get it.`,
  `Surrender declined. They've gone back to their guns.`,
  `We said no to their colours. They're firing again.`,
  `No terms. They know it, and they're coming back round.`,
  `They struck and we didn't accept it. The fight's still on.`,
  `We turned down the surrender. They've nothing to lose now.`,
  `Quarter refused. They've opened fire again.`,
  `We wouldn't take their surrender, and they've stopped asking.`,
];

// =============================================================================== combat callouts
// ------------------------------------------------------------------------------------ combat chatter
// What ships say in a fight. Short: these show in a bubble over the ship.
K['combat.taunt'] = { by: 'arch',
  interceptor: [
    `"Catch me, then."`,
    `"You're too slow to turn with me."`,
    `"In and out before your turrets come round."`,
    `"I'll be behind you in a moment."`,
    `"Fast pass, coming down your port side."`,
  ],
  brawler: [
    `"I'm coming straight in."`,
    `"Close range, all guns."`,
    `"Get in close and stay there."`,
    `"I don't dodge. Brace."`,
    `"Alongside, and we'll see whose plating holds."`,
  ],
  sniper: [
    `"I'll stay out here, thanks."`,
    `"You're in my range and I'm not in yours."`,
    `"Holding at distance. Take your time."`,
    `"Come closer if you like. I'll only back off."`,
    `"Long guns, steady fire."`,
  ],
  capital: [
    `"Bringing the main guns to bear."`,
    `"Turning to broadside."`,
    `"All batteries, on my mark."`,
    `"Screen ships forward. I'll take the big one."`,
    `"Heavy guns ranged. Firing."`,
  ],
  leader: [
    `"Stay together and take them one ship at a time."`,
    `"On my target, all of you."`,
    `"Go in pairs. Going in alone is how we lost Jory."`,
    `"Wide on both sides, then close."`,
    `"Pack's with me. Start with the escorts."`,
  ],
  ace: [
    `"Good. I was hoping for a real pilot."`,
    `"Let's see how you fly."`,
    `"One pass each, then I'll know."`,
    `"You turn well. I turn better."`,
    `"I've done this more often than you have."`,
  ],
  coward: [
    `"There's more of us coming. You should leave."`,
    `"I don't want trouble, only the cargo."`,
    `"Stay back. I mean it."`,
    `"We can still call this off."`,
    `"Don't make me shoot. I'm not good at it."`,
  ],
  fanatic: [
    `"I'm not leaving this fight."`,
    `"You'll have to kill the ship to stop me."`,
    `"This is for the ones you already sank."`,
    `"No surrender, whatever happens."`,
    `"I'll ram you if the guns go."`,
  ],
  raider: [
    `"Not you. The freighters behind you."`,
    `"We're here for the cargo. Stand aside and keep your paint."`,
    `"Haulers first. You can wait."`,
    `"Leave us the freight and there's no fight."`,
    `"My hold's empty and I mean to fill it."`,
  ],
  ambusher: [
    `"Now."`,
    `"Surprise."`,
    `"Lights on, guns on."`,
    `"You flew right over us."`,
    `"Out of the dust, all of you."`,
  ],
  _: [
    `"Guns hot. Going in."`,
    `"Engaging."`,
    `"You picked a bad lane."`,
    `"Weapons free."`,
  ],
};
K['combat.panic'] = [
  `"Break off. This wasn't the deal."`,
  `"She's got too many guns. Who said she was a freighter?"`,
  `"I'm hit and venting. I'm leaving."`,
  `"It's not worth my share."`,
  `"Shields gone. I'm out."`,
  `"Run. Every ship for herself."`,
  `"That's not a merchant. That was never a merchant."`,
  `"Drive's all I've got left and I'm using it."`,
  `"Falling back. Don't wait for me."`,
  `"We were told one ship with no escort."`,
];
K['combat.wingman'] = [
  `"I've got their tail. Somebody take the nose."`,
  `"Missile away. Keep them busy till it lands."`,
  `"Their port shield's down. Port side, everyone."`,
  `"I'm on your wing."`,
  `"Breaking left. Cover me."`,
  `"Two's hit but still flying."`,
  `"They're turning for the jump point. Cut them off."`,
  `"Good hit. Same place again."`,
  `"Close up. They pick off the one that drifts."`,
  `"Their turrets track faster than we were told."`,
  `"Their drive's flickering. One more pass."`,
  `"I'm out of missiles. Guns only from here."`,
];
K['combat.boss.phase'] = { by: 'phase',
  1: [
    `"So they did send someone."`,
    `"You've come a long way to lose."`,
    `"Is that what my bounty buys? A {ship|small ship}?"`,
    `"Let's see what they're paying you for."`,
  ],
  2: [
    `"Better than the last one they sent."`,
    `"Shields at half. All hands to stations."`,
    `"That's enough standing off. Take us in."`,
    `"This one means it. Everything we've got."`,
  ],
  3: [
    `"All power to the guns. If we go, they come with us."`,
    `"I'm not striking. Put that in your report."`,
    `"The hull's going. Keep firing till it's gone."`,
    `"You won't enjoy the money."`,
  ],
  _: [
    `"Come on, then."`,
    `"Is that all they sent?"`,
    `"I've been expecting somebody."`,
  ],
};
K['combat.lastwords'] = [
  `"Tell them it took a whole—"`,
  `"Not the reactor. Anywhere but the—"`,
  `"Should've taken the toll and gone home."`,
  `"Abandon ship. Take the cat."`,
  `"Good shooting. Damn you."`,
  `"Get the crew to the boats."`,
  `"There's a strongbox under my bunk. Somebody have it."`,
  `"Tell them at the haven we didn't run."`,
  `"She's going. Everyone out."`,
  `"I thought we had you."`,
  `"Somebody write to my mother."`,
  `"That's the drive gone. That's all of it gone."`,
];
// A merchant under attack, calling for anyone.
K['combat.mayday'] = [
  `"Mayday, mayday. Merchant under attack in {system|this system}. Any armed ship, please."`,
  `"This is {name|a freighter}. Raiders on us and the shields are failing."`,
  `"Any ship: they're cutting into our hold. We can pay for help."`,
  `"Pirates on both quarters and our escort's gone. Is anyone out there?"`,
  `"Mayday. We're a grain hauler with one gun. Somebody help us."`,
  `"To the {ship|armed ship} nearby: we're being robbed. There's a reward if you stop it."`,
  `"Mayday. They said this lane was patrolled and there's no patrol."`,
  `"Merchant ship in distress. Our insurers will pay whoever gets us out."`,
];
// A patrol or militia ship coming to help a friend of its government.
K['combat.assist'] = { by: 'gov',
  fed: [
    `"{ship|Vessel}, this is the Federation patrol. Hold your heading, we're engaging."`,
    `"Hostiles identified. Federation units responding."`,
    `"Patrol to the {ship|freighter}: stay on course and we'll take them off you."`,
    `"Federation cutter coming in on your port side."`,
  ],
  reb: [
    `"Militia coming in. Keep them busy another minute."`,
    `"Saw your trouble from the pad. We're up."`,
    `"Hang on, we're nearly with you."`,
    `"Colonial militia on your flank. Mind our line of fire."`,
  ],
  aur: [
    `"The Court has seen your difficulty. We are engaging."`,
    `"Stand aside, friend of the Empire. This needs a warship."`,
    `"You are under the Court's protection in this lane."`,
  ],
  none: [
    `"Harbour militia. This one's on the Guild's account."`,
    `"We're contracted to keep this lane clear. Engaging."`,
    `"Guild guns coming in. You can thank the harbourmaster later."`,
  ],
  _: [
    `"Patrol responding. Hold on."`,
    `"We see them. Coming in on your flank."`,
    `"Help's on the way, Captain."`,
  ],
};

// The player's own escorts. The same ship is the same captain every time (seeded by her name).
K['escort.ack'] = { by: 'order',
  formation: [`"Forming on your quarter."`, `"Formation, aye."`, `"Tucking in behind you."`, `"On your wing. Guns tight."`],
  defend: [`"Covering the flag."`, `"Defend, aye. They'll have to come through me."`, `"Staying close to you."`, `"We'll keep them off you."`],
  attack: [`"Weapons free."`, `"Attack, aye. Point us at it."`, `"Going in."`, `"Engaging your target."`],
  hold: [`"Holding off."`, `"Hold, aye. Call if you want us."`, `"Standing clear."`, `"We'll wait here."`],
  _: [`"Orders received."`, `"Aye, Captain."`, `"{name|The escort} acknowledges."`],
};
K['escort.kill'] = [
  `"Target destroyed."`,
  `"Got him."`,
  `"That's one down."`,
  `"Splash one. Next."`,
  `"{name|Escort} to flag: target destroyed."`,
  `"One less. That's today's pay earned."`,
];
K['escort.damage'] = [
  `"We're hit. Still with you."`,
  `"Shields down on {name|the escort}."`,
  `"Taking fire. Somebody get them off us."`,
  `"Hull breach aft. We're patching it."`,
  `"{name|Escort} is hurt. We can still shoot."`,
  `"Drive's damaged. We're slow but we're here."`,
  `"Heavy fire on us. Request cover."`,
  `"Lost a turret. Carrying on."`,
];
K['escort.loss'] = [
  `{name|The escort} is lost with all hands.`,
  `{name|The escort} broke up astern of us. No boats got away.`,
  `We've lost {name|the escort}. Her last signal was a firing solution.`,
  `{name|The escort} is gone. She held them off us long enough.`,
  `{name|The escort} took the fire meant for us and didn't come out of it.`,
];
K['escort.hired'] = [
  `Hired {name|an escort}: {amount|the going rate} a day.`,
  `{name|An escort} signed on at {amount|the going rate} a day.`,
  `New ship in the line: {name|an escort}, a {hull|warship}, at {amount|the going rate} a day.`,
  `{name|The escort} flies with us now. Her captain wants {amount|the going rate} a day, paid mornings.`,
  `Took on {name|an escort} for {amount|the going rate} a day.`,
];
K['escort.unpaid'] = [
  `Unpaid, {name|the escort} parts company.`,
  `{name|The escort} left the line this morning, owed a day's pay.`,
  `We missed the wages and {name|the escort} has gone.`,
  `{name|The escort} wasn't paid and has taken her guns elsewhere.`,
];

// ================================================================================== captain's log
// The log is the ship's own voice: "we", dry, brief, with Lowry (first mate) and Imber (engineer)
// heard now and then.

// ====================================================================================== the log
// Lowry writes it: "we", plain, what happened and what it means for the ship. She does not name
// herself. Anyone quoted is named. An entry in five carries something of her own.
K['log.arrive'] = { by: ['trait', 'gov'],
  fed: [
    `{system|Federation space}. Customs scans every hold on this lane.`,
    `Arrived in {system|a Federation system}. Patrols are regular here and the lanes are marked.`,
    `{system|Federation space}. Traffic control gave us a corridor and a speed limit.`,
    `{system|A Federation system}. No arms or Dreamleaf get through here without a search.`,
    `Jumped into {system|Federation space}. The beacon logged our registry on arrival.`,
    `{system|Federation space}. Safe lanes, and fines for anything out of order.`,
    `{system|A Federation system}. The patrol frequency is busy but none of it is about us.`,
    `Federation lanes at {system|this system}. Pirates are scarce this close to a patrol base.`,
    `{system|Federation space}. Fuel and repairs at standard rates, and everything is inspected.`,
    `Arrived, {system|Federation space}. A cutter passed us and went on.`,
    `{system|Federation space}. Lane buoys every thousand units, all lit.`,
    `{system|A Federation system}. A customs boat is working the inbound queue.`,
    `{system|Federation space}. Our standing here decides what the patrols do about us.`,
    `Arrived, {system|Federation space}. Merchant traffic in convoy, with a cutter at each end.`,
  ],
  reb: [
    `{system|Colonial space}. Farm traffic on the lane and a militia boat at the beacon.`,
    `Arrived in {system|a Colonial system}. The militia checks for rifles and Dreamleaf.`,
    `{system|Colonial space}. Haulers going both ways with grain and tools.`,
    `{system|A Colonial system}. Prices here follow the harvest.`,
    `Jumped into {system|Colonial space}. The beacon is hand-painted, and it works.`,
    `{system|Colonial space}. Small ports, and fair prices on food and seed.`,
    `{system|A Colonial system}. The militia is thin out here and raiders know it.`,
    `Colonial lanes at {system|this system}. Somebody on the pad frequency is selling a tractor.`,
    `{system|Colonial space}. They buy machinery and medicine and sell what they grow.`,
    `Arrived, {system|Colonial space}. A militia boat asked our business and wished us well.`,
    `{system|Colonial space}. A grain convoy is forming up for market.`,
    `{system|A Colonial system}. The lane markers are old Federation ones, repainted.`,
    `{system|Colonial space}. Militia boats here are armed haulers with a gun bolted on.`,
    `Arrived, {system|Colonial space}. Standing with the farms counts at these pads.`,
  ],
  aur: [
    `{system|Aurelian space}. A lamp is burning at the jump point, as at all of theirs.`,
    `Arrived in {system|an Aurelian system}. Outsiders keep to the marked lane here.`,
    `{system|Aurelian space}. Relics don't leave the Empire, and they search for them.`,
    `{system|An Aurelian system}. A Court frigate is holding station by the lamp.`,
    `Jumped into {system|Aurelian space}. We were told which lane was ours.`,
    `{system|Aurelian space}. Luxuries sell well here and the tithe comes off the top.`,
    `{system|An Aurelian system}. The Court's ships are large and slow and everywhere.`,
    `Aurelian lanes at {system|this system}. Nothing answered our hail but the lamp keeper's beacon.`,
    `{system|Aurelian space}. Good prices for metals and wine, and a search on the way out.`,
    `Arrived, {system|Aurelian space}. The traffic here is gilded and keeps its distance.`,
    `{system|Aurelian space}. The lamp keeper's tender is alongside the jump-point lamp.`,
    `{system|An Aurelian system}. Outsider ships are held to one corridor.`,
    `{system|Aurelian space}. A tithe barge is under escort on the main lane.`,
    `Arrived, {system|Aurelian space}. The Court's patrols watch and seldom hail.`,
  ],
  none: [
    `{system|A free system}. No flag here, only the Harbour Guild and its fees.`,
    `Arrived in {system|an independent system}. Hired militia on the lane, paid by the port.`,
    `{system|Independent space}. Everything is for sale and the pad fee is posted.`,
    `{system|A free port's system}. Traders from all three powers are on the lane.`,
    `Jumped into {system|independent space}. The harbour beacon read us its rates.`,
    `{system|Independent space}. No customs to speak of, and no patrol to call on.`,
    `{system|A free system}. The Guild's militia hunts outlaws and leaves the rest alone.`,
    `Independent lanes at {system|this system}. Mixed traffic, and a courier going flat out.`,
    `{system|Independent space}. Prices move faster here than anywhere.`,
    `Arrived, {system|a free system}. We weren't asked for papers.`,
    `{system|A free system}. Escort captains are touting for work on the open channel.`,
    `{system|Independent space}. The Guild posts every sailing, and the raiders read the list.`,
    `{system|A free port's system}. Brokers are quoting prices before we've cleared the jump point.`,
    `Arrived, {system|independent space}. An outlaw gets no welcome here either.`,
  ],
  pir: [
    `{system|A Rim system}. No patrols out here, so the guns are manned.`,
    `Arrived in {system|a Rim system}. There's a haven here, and the ships that winter at it.`,
    `{system|Rim space}. Skiffs on the scanner, keeping their distance for now.`,
    `{system|A Rim system}. Tolls are likely on this lane.`,
    `Jumped into {system|Rim space}. No beacon, and by the look of it somebody took it for scrap.`,
    `{system|Rim space}. The haven sells what the lawful ports won't.`,
    `{system|A pirate system}. We're being watched from the far side of the lane.`,
    `Rim lanes at {system|this system}. Wreckage near the jump point, some of it recent.`,
    `{system|Rim space}. Shields up and the turrets manned.`,
    `Arrived, {system|a Rim system}. Three contacts, none of them answering.`,
    `{system|Rim space}. A toll ship is sitting where the lane narrows.`,
    `{system|A Rim system}. Havens here deal in arms, leaf and relics.`,
    `{system|Rim space}. A raider is running for the haven with a full hold.`,
    `Arrived, {system|a Rim system}. Friends of the Table pass here untouched.`,
  ],
  settled: [
    `{system|Arrived}. Quiet lanes and steady traffic.`,
    `{system|Arrived}. A settled system, with haulers on schedule.`,
    `{system|Arrived}. Nothing on the scanner but trade.`,
    `{system|Arrived}. Well-charted space with every buoy in place.`,
    `{system|Arrived}. An ordinary day on an ordinary lane.`,
  ],
  war: [
    `{system|Arrived}. Debris on the lane from this morning's fighting.`,
    `{system|Arrived}. Both navies have been through here today.`,
    `{system|Arrived}. Warships on the scanner and convoys under guard.`,
    `{system|Arrived}. The war levy applies at the yards here.`,
    `{system|Arrived}. A raid went through an hour ago, by the wreckage.`,
  ],
  nebula: [
    `{system|Arrived}. Nebula all round us and the scanner range is down by half.`,
    `{system|Arrived}. Thick dust. Anything could be sitting cold near the jump point.`,
    `{system|Arrived}. We can't see the far beacon through the cloud.`,
    `{system|Arrived}. Good survey country, and good ambush country.`,
    `{system|Arrived}. The dust hides everything past a few thousand units.`,
  ],
  plague: [
    `{system|Arrived}. Quarantine buoys on the lane. The grey fever is here.`,
    `{system|Arrived}. The ports are charging quarantine fees.`,
    `{system|Arrived}. Medicine sells high in fever country.`,
    `{system|Arrived}. Few ships about, and most of them hospital boats.`,
    `{system|Arrived}. Passengers will pay to leave a plague world.`,
  ],
  sparse: [
    `{system|Arrived}. A long jump, and the fuel shows it.`,
    `{system|Arrived}. Thin lanes out here, and the next star is a long way off.`,
    `{system|Arrived}. Few ships and fewer pirates this far out.`,
    `{system|Arrived}. Haulage pays more on the long lanes.`,
    `{system|Arrived}. The jump took longer than the chart said.`,
  ],
  lawless: [
    `{system|Arrived}. A pirate king claims this lane and takes a toll on it.`,
    `{system|Arrived}. No patrols. The kings keep their own order here.`,
    `{system|Arrived}. Toll ships near the jump point.`,
    `{system|Arrived}. Bounties are rich in the kingdoms.`,
    `{system|Arrived}. More havens than ports in this stretch.`,
  ],
  _: [
    `{system|Arrived}. Nothing unusual on the scanner.`,
    `Jump complete. {system|The system} is quiet.`,
    `{system|Arrived}. Plotting for the nearest port.`,
    `{system|Arrived}. The drive is cooling and the lane is clear.`,
    `Arrived in {system|the next system}. All well aboard.`,
    `{system|Arrived}. Fuel is as expected.`,
    `{system|Arrived}. One hauler ahead of us on the lane.`,
    `Out of the jump at {system|the next system}, with no contacts close.`,
    `{system|Arrived}. Jump complete, no damage.`,
    `{system|Arrived}. Scanner is clear out to the first beacon.`,
    `{system|Arrived} on schedule.`,
    `In {system|the system}. The lane ahead is open.`,
    `{system|Arrived}. Two contacts, both merchant.`,
    `{system|Arrived}. Hold secure, drive steady.`,
    `{system|Arrived}. Nothing followed us through.`,
    `Arrived at {system|the next system} with fuel to spare.`,
    `{system|Arrived}. Course laid for the pad.`,
    `{system|Arrived}. A convoy is forming up near the far jump point.`,
    `{system|Arrived}. All stations report ready.`,
    `{system|Arrived}. The chart for this system is up to date.`,
  ],
};

K['log.capital'] = { by: 'gov',
  fed: [
    `{planet|The capital} is the Federation's seat. Every office and every form starts here.`,
    `This is {planet|the Federation capital}. The yards are the best in their space and the patrols are thickest.`,
    `{planet|The capital}. Naval traffic, liners and more customs boats than we've seen anywhere.`,
    `Capital system. {planet|The Federation's seat} has the full shipyard and the full outfitter.`,
    `{planet|The Federation capital}. Standing with them counts for most here.`,
  ],
  reb: [
    `{planet|The capital} is where the Colonial assembly sits. It's a farm town with a bigger pad.`,
    `This is {planet|the Colonial capital}. The yard builds armed haulers and not much else.`,
    `{planet|The capital}. Militia boats from every farm world are drawn up in the roads.`,
    `Capital system. {planet|The assembly's world} has the best prices on Colonial gear.`,
    `{planet|The Colonial capital}. Somebody is arguing on the open frequency.`,
  ],
  aur: [
    `{planet|The capital} is the seat of the Court. The lamps here are the oldest.`,
    `This is {planet|the Aurelian capital}. Outsiders land at one pad and are watched.`,
    `{planet|The capital}. Gilded hulls at anchor and a lamp at every approach.`,
    `Capital system. {planet|The Court's world} sells what the Empire lets outsiders buy.`,
    `{planet|The Aurelian capital}. The traffic gives way to Court ships and so do we.`,
  ],
  _: [
    `{planet|This world} is a capital. The yard and the outfitter are the best for some distance.`,
    `A capital system. Heavier patrols, and better ships for sale.`,
    `{planet|The capital}. More traffic than anywhere on this side of the chart.`,
    `This is the capital of these parts.`,
  ],
};

K['log.dock'] = { by: 'gov',
  fed: [
    `Docked at {planet|a Federation port}. The pad crew had us through the lock in four minutes.`,
    `{planet|Federation port}. Landing fee paid, fuel topped off.`,
    `Down at {planet|a Federation pad}. Customs looked at the manifest and stamped it.`,
    `Docked, {planet|Federation port}. The market board is posted by the lock.`,
    `{planet|A Federation port}. Clean pad, fixed prices on fuel, and a queue for the harbour office.`,
    `Landed at {planet|a Federation port}. The outfitter is open and the bar is licensed.`,
    `{planet|Federation pad}. Refuelled. The harbourmaster's clerk took our registry.`,
    `Docked at {planet|a Federation port} between a liner and a patrol cutter.`,
  ],
  reb: [
    `Docked at {planet|a Colonial port}. The pad is packed earth and the fuel is honest.`,
    `{planet|Colonial port}. Refuelled by a boy with a hand pump.`,
    `Down at {planet|a Colonial pad}. They asked what we were carrying and whether we'd eaten.`,
    `Docked, {planet|Colonial port}. The market is a barn with a chalkboard.`,
    `{planet|A Colonial port}. Haulers loading grain on both sides of us.`,
    `Landed at {planet|a Colonial port}. Fuel topped off and the tab is at the bar.`,
    `{planet|Colonial pad}. A militia boat is parked next to us with its cowling off.`,
    `Docked at {planet|a Colonial port} in the rain.`,
  ],
  aur: [
    `Docked at {planet|an Aurelian port}, at the outsiders' pad.`,
    `{planet|Aurelian port}. Refuelled by a crew that didn't speak to us.`,
    `Down at {planet|an Aurelian pad}. A steward recorded our names and our cargo.`,
    `Docked, {planet|Aurelian port}. The tithe is taken before the market opens to us.`,
    `{planet|An Aurelian port}. Lamps along the pad edge, lit in daylight.`,
    `Landed at {planet|an Aurelian port}. We may use the lounge and one street.`,
    `{planet|Aurelian pad}. Fuel is dear, and they searched the hold for relics.`,
    `Docked at {planet|an Aurelian port} beside a Court yacht.`,
  ],
  none: [
    `Docked at {planet|a free port}. The pad fee was on the board and we paid it.`,
    `{planet|Free port}. Refuelled, and the Guild's clerk has our registry.`,
    `Down at {planet|a free port}. Ships of every flag on the pads.`,
    `Docked, {planet|free port}. The market is loud and the prices change while you watch.`,
    `{planet|A free port}. No customs. The harbourmaster's fee covers everything.`,
    `Landed at {planet|a free port}. Somebody tried to sell us a share in a hauler before the lock opened.`,
    `{planet|Free port pad}. Fuel at the posted rate plus two percent.`,
    `Docked at {planet|a free port}. The bar is across the pad.`,
  ],
  pir: [
    `Docked at {planet|a haven}. We weren't asked for a manifest.`,
    `{planet|Haven}. Refuelled, and we paid in advance.`,
    `Down at {planet|a haven}. Guns stay loaded on the pad here.`,
    `Docked, {planet|haven}. The market sells arms, leaf and relics openly.`,
    `{planet|A haven}. Skiffs parked three deep and a corsair being patched.`,
    `Landed at {planet|a haven}. The fence's shop is behind the bar.`,
    `{planet|Haven pad}. The fuel is watered, as Brant's guide warns.`,
    `Docked at {planet|a haven}. Left a watch aboard.`,
  ],
  _: [
    `Docked at {planet|port}. Refuelled.`,
    `Down at {planet|the pad}. Fuel topped off and the hold is open.`,
    `Landed at {planet|port}.`,
    `Docked. {planet|The port} has fuel and a market.`,
    `{planet|Port}. Landing fee paid and the tanks are full.`,
    `On the pad at {planet|port}. All well.`,
    `{planet|Port}. Tanks full, and the market is open.`,
    `Docked at {planet|port}. The job board is at the bar.`,
    `Down at {planet|the port}. Outfitter and yard are both open.`,
    `Landed at {planet|port} and paid the fee.`,
    `Docked at {planet|port}. The crew has two hours ashore.`,
    `{planet|Port}. Hull checked, nothing to report.`,
  ],
};

K['log.trade.good'] = [
  `Sold the {cargo|cargo} at {planet|the port} for {amount|a good price}. Best price this month.`,
  `{amount|A good sum} for the {cargo|cargo} at {planet|the port}.`,
  `Good sale at {planet|the port}: {amount|well above cost}. They were short of {cargo|it}.`,
  `The hold is empty and we made {amount|a profit} on it.`,
  `{cargo|The cargo} went at the top of the market, {amount|a good price}.`,
  `Sold at {planet|the port} for {amount|a profit}. Pip: "Can we fill her again here, kid? Captain, I mean."`,
  `{amount|A profit} at {planet|the port}. That covers the week's wages and fuel.`,
  `Sold out at {planet|the port}. {amount|The profit} goes in the book.`,
];
K['log.trade.bad'] = [
  `Sold the {cargo|cargo} at {planet|the port} for {amount|less than we paid}. The price had dropped before we landed.`,
  `A poor sale at {planet|the port}: {amount|a loss}, because somebody got here first.`,
  `{cargo|The cargo} went for {amount|under cost}. The market here was already full of it.`,
  `We lost money on the {cargo|cargo} at {planet|this port}.`,
  `Sold at a loss at {planet|the port}, {amount|not much}. Better than carrying it another jump.`,
  `{amount|A loss} on the {cargo|cargo}. The rumour we bought on was a week old.`,
];
K['log.trade.buy'] = [
  `Loaded {n} tons of {cargo|cargo} at {planet|the port}.`,
  `Bought {cargo|cargo} at {planet|the port}, {n} tons.`,
  `{cargo|Cargo} aboard at {planet|the port}. It was cheap here.`,
  `Took on {n} tons of {cargo|cargo}. The price at {planet|this port} was low.`,
  `Hold loaded with {cargo|cargo} from {planet|the port}.`,
  `Filled up on {cargo|cargo} at {planet|the port}. Pip had to sit on the last crate to shut the hatch.`,
];
K['log.escape'] = [
  `Got clear with the hull at {n|a few} percent.`,
  `We ran and they didn't follow. Hull at {n|a few} percent.`,
  `Broke away at the jump point, and the shields are recharging.`,
  `Out of range. Hull's at {n} percent and holding.`,
  `Shook them off. Imber: "So I'll be wanting that pump after all."`,
  `We're clear. Hull {n} percent, and no one hurt.`,
  `Escaped with the drive past its mark. It'll need looking at in port.`,
  `Away. They gave up the chase after the second beacon.`,
  `Got out. There's a hole aft that wasn't there this morning.`,
  `Clear of them, with {n|a few} percent of hull left. I kept a lamp lit in the hold the whole run.`,
];
K['log.death'] = [
  `We lost the {ship|ship}. Everyone got to the boats. The Guild has a {hull|new hull} waiting at {planet|the nearest port}.`,
  `The {ship|ship} is gone. The insurers have put us in a {hull|replacement} at {planet|the nearest port}.`,
  `The {ship|ship} was destroyed. The crew is complete, and the claim cost {amount|the excess}.`,
  `Lost the {ship|ship} with the cargo and the survey logs. We fly a {hull|replacement} from {planet|the nearest port}.`,
  `The {ship|ship} broke up under us. The boats were picked up within the hour.`,
  `Total loss. Insurance paid for a {hull|new hull}, less {amount|the excess}.`,
  `We lost her. Joss got the big pot into the boat and Imber got his tools.`,
  `The {ship|ship} is lost. I had the ledger with me in the boat.`,
];
K['log.warrants'] = [
  `The warrants were served when we lost the ship. We're wanted now and no longer outlawed.`,
  `Losing the ship settled the worst of our record. Outlaw is down to wanted.`,
  `The loss was taken as the warrants served. Ports will open to us again, with fees.`,
];
K['log.hull'] = [
  `New ship: a {hull|new hull}. Imber: "So I'll have her apart by tonight to see what they've hidden."`,
  `We've moved into a {hull|new hull}. More hold, more guns and a bigger fuel bill.`,
  `Bought a {hull|new hull}. The crew is carrying kit across the pad.`,
  `The {hull|new ship} is ours. The old one's sold to the yard.`,
  `Took delivery of a {hull|new hull}.`,
];
K['log.bay'] = [
  `Bay refit: {name|a fitting}, level {n}.`,
  `Refitted {name|a bay fitting} to level {n}.`,
  `{name|The bay fitting} is up to level {n}.`,
  `Bay fitted: {name|a new fitting}.`,
  `The yard has reworked {name|the bay} to level {n}. Brisk went over it after them.`,
  `{name|The fitting} is reworked to level {n}, and the yard's taken its old parts in part payment.`,
  `Level {n} on {name|the bay fitting}. The yard wants the bay left alone for a day.`,
  `{name|A new fitting} is in the bay and bolted down.`,
  `The yard crew lowered {name|the fitting} into the bay and wired it to the board.`,
  `{name|A fitting} is in. The bay's full of packing and the crew are sweeping it out.`,
  `Bay fitted on the pad: {name|a new fitting}. It took two hours and a crane.`,
  `We've {name|a new fitting} in the bay. The yard tested it once and signed for it.`,
  `{name|The new fitting} is aboard and in the bay. The old mounts went back to the yard.`,
  `Fitted {name|a bay fitting} and paid the yard. It's on the board and answering.`,
];
K['log.refit'] = [
  `Refit done: {name|the ship}, level {n}.`,
  `The yard finished the {name|refit}.`,
  `{name|Refit} complete, level {n}.`,
  `Refitted {name|the ship}. Imber signed it off.`,
];
K['log.outfit'] = [
  `Fitted: {name|a new outfit}.`,
  `Installed {name|a new outfit}.`,
  `{name|New gear} aboard and wired in.`,
  `Bought {name|an outfit} and had it fitted on the pad.`,
  `{name|New equipment} fitted. Imber is reading the manual.`,
  `{name|The new outfit} is in and tested. The yard took the packing away with them.`,
  `Paid for {name|the outfit} and the fitting. It's on the board now.`,
  `{name|A new outfit} is aboard. The yard ran it up twice before they signed.`,
  `The outfitter's crew fitted {name|the outfit} in under an hour.`,
  `{name|The outfit} is wired in and drawing power.`,
  `Fitted on the pad: {name|a new outfit}. The receipt's in the ship's book.`,
  `We've {name|new gear} aboard. The fitter left the old housing on the pad for scrap.`,
];
K['log.rating'] = [
  `Combat rating: {rank|a new rating}.`,
  `The registries now list us as {rank|more dangerous}.`,
  `We're rated {rank|higher} after that last kill.`,
  `New rating: {rank|up one}. The bounty boards pay more attention to it than we do.`,
];
K['log.rep.up'] = { by: 'gov',
  fed: [`Our standing with the Federation is now {rank|better}.`, `The Federation has us down as {rank|a friend}. Patrols will be easier.`, `{rank|Better standing} with the Federation. It counts at their yards.`],
  reb: [`The Colonies count us {rank|a friend} now.`, `Standing with the Colonies: {rank|better}. Word gets round the farms.`, `We're {rank|better thought of} in Colonial space.`],
  aur: [`The Court now regards us as {rank|tolerated}.`, `Standing with the Empire: {rank|better}.`, `We are {rank|better known} to the Court. They let us further in.`],
  none: [`The free ports rate us {rank|better}.`, `Guild standing: {rank|better}. Fees should ease.`, `We're {rank|well regarded} at the free ports now.`],
  pir: [`The Rim has us as {rank|less of a mark}.`, `Standing on the Rim: {rank|better}.`, `The crews count us {rank|closer to their own} now.`],
  _: [`Our standing with {govName|them} is now {rank|better}.`, `{govName|They} think better of us: {rank|a step up}.`, `Standing improved with {govShort|them}.`],
};
K['log.rep.down'] = { by: 'gov',
  fed: [`Our standing with the Federation has dropped to {rank|worse}.`, `The Federation lists us as {rank|suspect} now. Expect stops.`, `{rank|Worse standing} with the Federation after that.`],
  reb: [`The Colonies have us as {rank|suspect} now.`, `Standing with the Colonies fell to {rank|worse}.`, `We're {rank|less welcome} in Colonial space.`],
  aur: [`The Court now regards us as {rank|unwelcome}.`, `Standing with the Empire fell to {rank|worse}.`, `We've lost ground with the Court: {rank|a step down}.`],
  none: [`The free ports rate us {rank|worse}.`, `Guild standing dropped to {rank|worse}. Fees will go up.`, `We're {rank|less welcome} at the free ports.`],
  pir: [`The Rim has marked us {rank|prey}.`, `Standing on the Rim fell to {rank|worse}.`, `The crews count us {rank|fair game} again.`],
  _: [`Our standing with {govName|them} fell to {rank|worse}.`, `{govName|They} think less of us: {rank|a step down}.`, `Standing lost with {govShort|them}.`],
};
K['log.charter'] = { by: 'gov',
  fed: [`{name|The Meridian Line} is finished. The Federation has issued us its {perk|Letter of Marque}.`, `Sub-Registrar Orme signed the {perk|Letter of Marque} over. Federation ports and restricted gear are open to us.`],
  reb: [`{name|Free Stars} is finished. The Colonies have granted us their {perk|Free Trader's Charter}.`, `Speaker Fallow handed us the {perk|Free Trader's Charter}. Better terms at every Colonial pad.`],
  aur: [`{name|The Gilded Court} is finished. The Empire has granted us its {perk|Imperial Writ}.`, `Legate Vantis delivered the {perk|Imperial Writ}. Court outfitters will sell to us now.`],
  none: [`{name|The Open Ledger} is finished. The Guild has put its {perk|Seal} on us.`, `Underwriter Hythe stamped the {perk|Guild Seal}. Free-port fees drop for us.`],
  pir: [`{name|The Brethren's Table} is finished. We carry the {perk|Black Ticket} now.`, `Orla Rusk gave us the {perk|Black Ticket}. The havens will deal with us as their own.`],
  _: [`{name|The job} is finished. {govName|They} have granted us their {perk|charter}.`, `We hold {perk|a charter} from {govName|them} now: better terms in port, and their restricted gear.`, `{perk|The charter} is ours.`],
};
K['log.event'] = { by: 'event',
  famine: [
    `News: famine on {planet|a nearby world}. Food and water sell high there.`,
    `Famine reported at {planet|a nearby world}, in {system|a system on the chart}. They're paying well for food.`,
    `{planet|A world nearby} is short of food. A full hold of it would pay.`,
  ],
  boom: [
    `News: a building boom on {planet|a nearby world}. Industry there is buying everything.`,
    `{planet|A nearby world} is building. Metal and equipment sell high.`,
    `Boom at {planet|a nearby port}, in {system|a charted system}. Industrial goods are wanted.`,
  ],
  festival: [
    `News: a festival on {planet|a nearby world}. Luxuries sell at a premium.`,
    `Festival at {planet|a nearby port}. They'll pay over the odds for luxury goods.`,
    `{planet|A world nearby} is celebrating something, and the luxury price is up.`,
  ],
  outbreak: [
    `News: an outbreak on {planet|a nearby world}. Medical supplies are short.`,
    `Sickness at {planet|a nearby port}. Medicine sells high there.`,
    `{planet|A nearby world} is asking for medical supplies, in {system|a charted system}.`,
  ],
  glut: [
    `News: a bumper harvest on {planet|a nearby world}. Food is cheap there.`,
    `{planet|A nearby world} has more food than it can sell. A good place to load.`,
    `Harvest glut at {planet|a nearby port}. Buy food there and carry it somewhere hungry.`,
  ],
  shortage: [
    `News: a fuel shortage on {planet|a nearby world}. Reactor fuel is rationed.`,
    `{planet|A nearby port} is short of reactor fuel and paying for it.`,
    `Fuel is rationed at {planet|a nearby world}, in {system|a charted system}.`,
  ],
  blockade: [
    `News: pirates have ringed {planet|a nearby port}. Prices there are high, and so is the bounty on the raiders.`,
    `{planet|A nearby port} is blockaded. Everything sells dear to whoever gets through.`,
    `Raiders are blockading {planet|a port nearby}. There's a bounty for breaking it.`,
  ],
  _: [
    `News from {system|up the lane}: prices have moved at {planet|one of the ports}.`,
    `Word of {name|a change} at {planet|a nearby port}.`,
    `Market news from {system|a nearby system}.`,
  ],
};
K['log.seized'] = [
  `{n|Some} tons of contraband seized, and a fine of {amount|more than it was worth}.`,
  `Customs took {n} tons of contraband and fined us {amount|heavily}.`,
  `Lost the contraband to {govShort|the law}, with {amount|a fine} on top.`,
  `The search found it. {n|Some} tons gone and {amount|a fine} to pay.`,
];
K['log.haggle.won'] = [
  `Pressed the buyer on the {cargo|cargo} and he came up {amount|a little}.`,
  `The buyer gave {amount|more} on the {cargo|cargo} when pushed.`,
  `Haggled {amount|a better price} out of the {cargo|cargo} sale.`,
  `Got {amount|extra} for the {cargo|cargo} by holding out.`,
];
K['log.haggle.lost'] = [
  `Pressed the buyer on the {cargo|cargo} too hard and he walked. We're down {amount|some of the profit}.`,
  `The buyer reopened the {cargo|cargo} contract. It cost us {amount|part of the sale}.`,
  `Haggling over the {cargo|cargo} went badly: {amount|a loss}.`,
  `Pushed too far on the {cargo|cargo}. {amount|Some of it} had to go back.`,
];
K['log.blind.spool'] = [
  `Spooling for a blind jump to {system|a charted system}. No lane.`,
  `Blind jump to {system|the target}: double fuel, and a risk to the hull.`,
  `Setting up a jump off the lanes, to {system|a charted system}.`,
];
K['log.blind.ok'] = [
  `The blind jump held. {system|We're there}, by the short way.`,
  `Out of the blind jump at {system|the target}, undamaged.`,
  `{system|Arrived} off the lanes. No damage.`,
  `Blind jump complete: {system|on target}.`,
];
K['log.blind.hurt'] = [
  `The blind jump hurt us. {system|We're there}, with hull damage.`,
  `Came out of the blind jump at {system|the target} with plates sprung. Imber: "So that's what the lanes are for."`,
  `Blind jump to {system|the target} cost us hull.`,
  `{system|Arrived}, damaged. The short way isn't free.`,
];
// Derelicts and artifacts: each a very small story.
K['log.find.derelict'] = [
  `A derelict, cold and nameless, with her hatches open. We take what the dark has finished with.`,
  `A derelict in {system|the dark}: a hauler, holed once, cargo intact. Her log ends mid-sentence. Salvage: {amount}.`,
  `Found a courier adrift, tanks dry, crew gone, table laid for four. Salvage worth {amount}.`,
  `A survey boat, long dead. Her last chart shows this spot with a neat cross and the word "here". {amount}.`,
  `A derelict liner's lifeboat, empty, its beacon still calling after thirty years. {amount} for the hull.`,
  `An old militia cutter, shot through. Somebody had painted eleven kills on her and started a twelfth. {amount}.`,
  `A freighter with her hold welded shut from the inside. Imber cut it open. Farm tools, a great many. {amount}.`,
  `A wreck in {system|this system} with no name and no flag, and a strongbox nobody came back for. {amount}.`,
  `A drifting yacht, a card game still on the table, all four hands very good. Salvage: {amount}.`,
  `A prospector's hulk. He found what he was looking for, and it's still in the hold. {amount}.`,
  `A wreck so old the registry does not know it. Her builders' plate is in a script Lowry cannot read. {amount}.`,
  `A derelict tug, towline still paid out to nothing. Whatever she was towing let go, or left. {amount}.`,
  `A Wren shuttle, adrift near the edge of {system|the system}. Same yard as our first. Same year. {amount}, and an odd feeling.`,
  `A smuggler's sloop with a false hold, and a second false hold inside that. {amount} from the third.`,
  `A dead ship with her lights still on. The reactor will outlast everyone who knew her name. Salvage: {amount}.`,
];
K['log.find.artifact'] = [
  `An artifact, adrift: old, warm, and nothing the scanner has a word for. The Academy will pay, and will not explain.`,
  `An artifact, adrift in {system|the dark}: a lamp of no metal we know, still faintly warm. The Academy pays {amount}.`,
  `We haul in a slab of worked stone, older than the lanes, carved with a chart of stars that are not these. The Academy pays {amount}.`,
  `An artifact: a sealed casket, Aurelian work, and inside it a perfectly ordinary Federation fuel gauge. The Academy pays {amount} and asks us not to mention it.`,
  `A ring of dull gold a metre across, turning by itself. The Academy pays {amount} and sends two people to collect it rather than one.`,
  `Something that hums. That is the whole of our survey. The Academy is delighted: {amount}.`,
  `A ship's bell, cast in a foundry that the registry says never existed. The Academy pays {amount}.`,
  `An artifact from before the governments: a navigation beacon, dead, pointed at the Rift. The Academy pays {amount}.`,
  `A hull fragment with writing on it. Lowry says it is a ledger. Somebody was owed a great deal, a long time ago. {amount} from the Academy.`,
  `A glass sphere with a tiny galaxy in it. Not this one. The Academy pays {amount} and wants to know where we were standing.`,
  `An old lamp, drifting, lit. No fuel, no cell, no explanation. The Academy pays {amount} and does not offer one either.`,
  `A logbook in a pressure case. The entries are in our own trade cant; the dates are not possible. The Academy pays {amount}.`,
  `A star chart engraved on a brass plate. Every lane on it is one jump longer than ours. The Academy pays {amount}.`,
];
K['log.find.cache'] = [
  `The cache was where they said.`,
  `The cache was where they said. Salvage worth {amount}.`,
  `The courier's lead was good: a sealed cache, untouched. {amount}.`,
  `Found it, exactly as sold. {amount}.`,
  `A pod of somebody's hidden profits, drifting where the lead put it. It's ours now: {amount}.`,
  `The lead paid off: {amount} in salvage.`,
  `There it was. Whoever hid it never came back for it. {amount}.`,
];
K['log.lead'] = [
  `A lead worth following: a derelict cache in {system|a nearby system}.`,
  `The lead points to a cache in {system|a nearby system}.`,
  `Marked a cache on the chart, in {system|a nearby system}.`,
];
K['log.discover'] = [
  `Discovered the {system|new} system.`,
  `New on the chart: {system|a system}.`,
  `Charted {system|a new system}.`,
  `{system|A new system}, logged and named.`,
  `First survey of {system|this system}.`,
  `{system|A new system} goes on the chart.`,
  `Added {system|a system} to the chart.`,
  `{system|New system} surveyed from the jump point.`,
];
K['log.survey'] = [
  `Survey data sold: {amount|a fair price}.`,
  `Sold the survey of {nWord|several} system{s|s} at {planet|the port} for {amount|a fair price}.`,
  `The cartographers at {planet|the port} paid {amount|well} for our charts.`,
  `{amount|Payment} for survey data. More of {galaxy|the galaxy} is on the public chart now.`,
];
K['log.kill'] = [
  `Destroyed {name|the pirate}. Bounty {amount|paid}.`,
  `{name|The pirate} is destroyed. {amount|The bounty} to our account.`,
  `Kill confirmed: {name|a pirate}. The bounty is {amount|posted}.`,
  `{name|The pirate} broke up under our guns. {amount|A bounty} for it.`,
  `One less on the lane: {name|a pirate}. Bounty {amount|claimed}.`,
  `Sank {name|the pirate}. {amount|The bounty} goes in the book.`,
  `{name|The pirate} is gone. We collect {amount|the bounty} at the next port.`,
  `{name|The pirate} destroyed. Brisk: "That's one. I'll paint her tonight."`,
  `Finished {name|the pirate} on the second pass. Bounty {amount|claimed}.`,
  `{name|The pirate} won't trouble this lane again. {amount|The bounty} is ours.`,
  `Destroyed {name|a raider} and logged the kill for {amount|the bounty}.`,
  `{name|The pirate}'s reactor went. Bounty {amount|claimed}, and no damage to us worth noting.`,
  `Another kill: {name|a pirate}, {amount|with a bounty}.`,
  `{name|The pirate} is wreckage. {amount|The bounty} is filed.`,
];
K['log.kill.spotter'] = [
  `The {govAdj|local} patrol killed {name|the pirate}. We get a spotter's share: {amount|a little}.`,
  `{name|The pirate} went to the {govAdj|local} patrol's guns. Spotter's share to us, {amount|a small sum}.`,
  `Patrol kill. We marked {name|the target} for them and get {amount|a share}.`,
  `The {govAdj|local} patrol finished {name|the pirate}. {amount|A spotter's share} for pointing.`,
];
K['log.plunder'] = [
  `Boarded {name|the pirate} and took {amount|what she carried}.`,
  `Plundered {name|the hulk}: {amount|a fair haul} in cargo.`,
  `{name|The pirate}'s hold is in ours now. Worth {amount|a fair sum}.`,
  `Boarding party back from {name|the hulk} with {amount|cargo}.`,
  `Stripped {name|the pirate} of {amount|her cargo} and left the hull.`,
];
K['log.disabled'] = [
  `{name|The enemy} is disabled. Boarding.`,
  `{name|The enemy} has lost her drive, and the boarding party is going across.`,
  `{name|She} is dead in space. Going alongside.`,
  `Disabled {name|the enemy}. Brisk has the boarders at the lock.`,
  `{name|The enemy} has no drive and no guns. The boarders are in the lock.`,
  `{name|She}'s stopped dead. Brisk is taking a party across.`,
  `We've knocked out {name|the enemy}'s drive. Boarding now.`,
  `{name|The enemy} is drifting. Grapples on, and the boarders are going over.`,
  `{name|She} can't move or fire. Going alongside to board.`,
  `Disabled. {name|The enemy}'s lock is open and our people are going through it.`,
  `{name|The enemy} is out of the fight. Brisk wants her taken whole.`,
  `{name|The enemy}'s screens and drive are gone. We're putting boarders across.`,
];
K['log.capture'] = [
  `Boarders have taken {name|the ship}. She's ours.`,
  `{name|The ship} is captured. A prize crew is aboard.`,
  `We hold {name|the prize}. Her crew went off in the boats.`,
  `{name|The ship} is taken, with her drive and guns intact.`,
];
K['log.piracy'] = [   // (amount: what her wreck spilled, in canisters)
  `Destroyed {name|the merchant}. Her cargo, {amount|a fair haul} of it, is drifting in canisters, and her flag won't forget.`,
  `We sank {name|a merchant}. What she carried, worth {amount|plenty}, went over the side. It will cost us standing.`,
  `{name|The merchant} is gone, and {amount|her freight} is spilled in canisters behind her. Ports will hear of it.`,
  `{name|The merchant} broke up and spilled her hold, {amount|a good deal of cargo} all told. Her nation will hear of it.`,
];
K['log.firedon'] = [
  `We fired on {name|a lawful ship}. {govName|Her government} will hold it against us.`,
  `Shots exchanged with {name|a lawful ship}. Our standing with {govName|them} drops.`,
  `We hit {name|a ship} under {govAdj|a government's} protection, and it's on the record.`,
];
K['log.enemy'] = [
  `Destroyed {name|a lawful ship}. {govName|Her government} names us an enemy.`,
  `We sank {name|a patrol ship}. {govShort|They} will shoot on sight now.`,
  `{name|The ship} is destroyed and we are outlaws to {govName|her government}.`,
];
K['log.closed'] = [
  `{planet|The port} turned us away at the pad. Fuel only.`,
  `{planet|The port} is closed to us. They'll sell fuel and nothing else.`,
  `No landing rights at {planet|this port} while {govName|its government} has us listed.`,
  `{planet|The port} refused us services, so we fuelled and left.`,
];
K['log.fee'] = [
  `Paid {amount|a fee} to land at {planet|the port}. That's what our record costs here.`,
  `Landing fee at {planet|the port}: {amount|extra}, on account of our standing.`,
  `{planet|The port} charged {amount|a wanted ship's fee} to set down.`,
];
K['log.pardon'] = { by: 'gov',
  pir: [
    `Bought into the Rim brotherhood for {amount|a price}. The lawful powers will hear of it.`,
    `Paid {amount|the price} at the haven. The crews count us one of their own now.`,
    `{amount|The buy-in} to the Table. Pirate bounties are closed to us from here.`,
  ],
  _: [
    `{govName|The government} wiped our record for {amount|a price}.`,
    `Paid {amount|the fine} and {govShort|they} cleared our name.`,
    `Pardon bought from {govName|the authorities}: {amount|not cheap}.`,
  ],
};
K['log.bribe.port'] = [
  `{amount|A sum} to the harbourmaster. {planet|The port} will look the other way this once.`,
  `Paid the harbourmaster at {planet|the port} {amount|his price} to let us dock.`,
  `{planet|The port} opened for {amount|a bribe}.`,
];
K['log.distress.call'] = [
  `Distress call: {name|a liner} is under attack in {system|a nearby system}, {nWord|a few} jump{s|s} off.`,
  `Mayday from {name|a ship} in {system|a nearby system}, {nWord|some} jump{s|s} away.`,
  `{name|A liner} is calling for help from {system|a nearby system}. It's {nWord|a few} jump{s|s} from here.`,
  `Picked up a mayday: {name|a merchant}, {system|a nearby system}.`,
];
K['log.distress.answer'] = [
  `Answering {name|the distress call}.`,
  `Course changed for {name|the ship in distress}.`,
  `We're going to help {name|them}.`,
  `Turning for {name|the mayday}. Full drive.`,
];
K['log.distress.saved'] = [
  `{name|The ship} is safe. Her owners paid {amount|a reward}.`,
  `Drove the raiders off {name|the ship}. Reward: {amount|paid}.`,
  `{name|The ship} is under way again. {amount|A reward} from her owners.`,
  `We got there in time for {name|them}. {amount|The reward} is in the book.`,
];
K['log.distress.late'] = [
  `Too late for {name|the ship}.`,
  `{name|The ship} was gone when we arrived.`,
  `We didn't reach {name|them} in time. There was nothing left to save.`,
  `{name|The ship} is wreckage. We were too far off.`,
];
K['log.rescued'] = [
  `Survivors of {name|the wreck} are aboard. Taking them to {planet|port}.`,
  `Lifted the crew off {name|the wreck}. Next stop {planet|the nearest port}.`,
  `We have {name|the wreck}'s people in the mess, and Joss is feeding them.`,
  `Found the survivors of {name|the wreck}. Course set for {planet|port}.`,
];
K['log.convoy.lost'] = [
  `A convoy freighter is lost.`,
  `We lost one of the convoy.`,
  `One freighter down. The convoy closes up.`,
  `A freighter in our charge was destroyed.`,
];
K['log.job.accept'] = [
  `Accepted: {name|a job}.`,
  `Took the job: {name|a contract}.`,
  `Signed for {name|a job} at the board.`,
  `New contract: {name|a job}.`,
];
K['log.job.done'] = [
  `Job done: {name|the contract}. Paid {amount|in full}.`,
  `Delivered at {planet|the port} and paid {amount|as agreed}.`,
  `{name|The job} is finished. {amount|The fee} is in the account.`,
  `Completed {name|the contract} at {planet|the port}.`,
  `Signed off and paid: {amount|the fee}.`,
];
K['log.job.failed'] = [
  `{name|The job} failed. No pay.`,
  `We didn't finish {name|the contract}. The client has been told.`,
  `Failed: {name|a job}. It costs us the fee and some standing.`,
];
K['log.bounty.here'] = [
  `{name|The target} is somewhere in {system|this system}.`,
  `The bounty's here: {name|the target}, in {system|this system}.`,
  `Scanner has {name|the target} in {system|this system}.`,
  `{name|Our bounty} is in this system.`,
];
K['log.raid'] = [
  `{govAdj|Foreign} raiders have jumped into {system|the system}. The patrol is turning to meet them.`,
  `A {govAdj|foreign} raid in {system|this system}.`,
  `Raiders under the {govAdj|enemy} flag, just arrived in {system|the system}.`,
  `{govAdj|Foreign} warships at the jump point. The local patrol has gone to action.`,
];
K['log.defence'] = [
  `{planet|The port} has launched its defence wing.`,
  `Defence wing up from {planet|the port}.`,
  `{planet|The port}'s fighters are launching to cover a merchant.`,
  `{planet|The port} is putting up its fighters.`,
  `The defence wing from {planet|the port} is climbing to meet the raiders.`,
  `Fighters off the pads at {planet|the port}, heading out to the fight.`,
  `{planet|The port} has scrambled its wing. They'll be on station in a minute or two.`,
  `Defence boats are lifting from {planet|the port}.`,
  `{planet|The port}'s wing is up. They're going for the raiders first.`,
  `Port defence is launching from {planet|the planet}.`,
];
K['log.siege.start'] = [
  `We've demanded tribute of {planet|the world}. Its defence fleet is launching.`,
  `Tribute demanded from {planet|the world}. They're sending up their ships.`,
  `{planet|The world} has our terms. The first wave is on its way up.`,
];
K['log.siege.wave'] = [
  `{planet|The world} is sending up its reserve.`,
  `A second wave from {planet|the world}.`,
  `More defenders launching from {planet|the world}.`,
];
K['log.siege.yield'] = [
  `{planet|The world} yields. It will pay {amount|tribute} a day.`,
  `{planet|The world} has agreed to {amount|tribute} a day.`,
  `Tribute from {planet|the world}: {amount|a daily sum}, starting tomorrow.`,
  `{planet|The world} gave in. {amount|The tribute} comes daily until they change their minds.`,
];
K['log.siege.hold'] = [
  `{planet|The world}'s defenders held. No tribute.`,
  `We couldn't break {planet|the world}'s defence.`,
  `{planet|The world} kept us off, and the demand is withdrawn.`,
];
K['log.siege.revolt'] = [
  `{planet|The world} has thrown off our tribute.`,
  `{planet|The world} has stopped paying.`,
  `Revolt on {planet|the world}. The tribute has ended.`,
];
K['log.blockade.broken'] = [
  `The blockade of {planet|the port} is broken.`,
  `{planet|The port} is open again and the raiders are gone.`,
  `We broke the ring round {planet|the port}.`,
];
K['log.story.next'] = [
  `There's more to this. Another job will be waiting at a bar.`,
  `That isn't the end of it. Someone will be looking for us at a bar.`,
  `The next part of this will find us in port.`,
];
K['log.story.hook'] = [
  `Someone at the bar has been asking for a captain.`,
  `There's a woman in a corner booth asking for a ship that isn't watched.`,
  `A stranger at the bar wants a captain for a private job.`,
];
K['log.story.end'] = [
  `{name|The story} is over.`,
  `That's the end of {name|it}.`,
  `{name|The business} is finished.`,
];
K['log.welcome'] = [
  `Welcome to {galaxy|the galaxy}. The {ship|Wren Shuttle} is fuelled and ready.`,
  `First entry for {galaxy|this galaxy}. We have a {ship|Wren Shuttle}, full tanks and an empty hold.`,
  `{galaxy|A new galaxy}. The {ship|Wren Shuttle} is ours and the chart is mostly blank.`,
];
// Orders, as the captain gave them.
K['log.orders'] = { by: 'order',
  trader: [`Orders: trade. Buy cheap, sell dear, avoid trouble.`, `Your orders are to trade. Plotting for the best prices we know of.`, `Trading, as ordered. The guns are for defence.`],
  explorer: [`Orders: explore. We're to chart what's off the edge of the map.`, `Your orders are to survey. Scanners up.`, `Surveying, as ordered. Unknown systems first.`],
  hunter: [`Orders: hunt. Bounties first.`, `Your orders are to hunt pirates. Guns manned.`, `Hunting, as ordered. Looking for the nearest bounty.`],
  _: [`Orders received, Captain.`, `New orders. Coming about.`, `Orders changed.`],
};
K['log.course'] = [
  `Course plotted for {system|the next port}: {nWord|a few} jump{s|s}.`,
  `Heading for {system|the next system}, {nWord|some} jump{s|s} off.`,
  `New course: {system|the next system}.`,
  `Plotted {nWord|several} jump{s|s} to {system|the destination}.`,
];

// ========================================================================================= the bar
// ========================================================================================== the bar
// What is in the room: plain, second person left out. By government, then by the kind of world.
K['bar.scene'] = { by: ['gov', 'ptype'],
  fed: [
    `The bar is licensed and lit like an office. Patrol crews are drinking along one wall.`,
    `A clean counter, a posted price list and a clock that's right.`,
    `Off-duty customs clerks have the corner table and a pack of cards.`,
    `A notice by the door lists what isn't allowed. The job board is beside it.`,
    `Navy ratings at the long table, haulers at the counter, and the news feed on low.`,
    `The room is quiet and the glasses are clean. A harbour clerk is eating alone.`,
  ],
  reb: [
    `The bar smells of stew and wet coats. Haulers and farmhands share the benches.`,
    `A stove, a chalkboard of prices, and a dog asleep under the counter.`,
    `Militia pilots are playing dominoes by the window with their boots off.`,
    `The room is loud with an argument about water rights. The job board hangs by the stove.`,
    `Seed catalogues on the counter and a rifle rack by the door, which is full.`,
    `Children are doing schoolwork at the end table. Someone has put the kettle on.`,
  ],
  aur: [
    `The lounge is hushed and lit by lamps. Outsiders sit at the tables nearest the door.`,
    `Gilt on the walls, a steward at the counter, and officers who don't look up.`,
    `A long quiet room. Court clerks are drinking something pale from small cups.`,
    `There is a lamp on every table and a second counter you aren't shown to.`,
    `Petitioners wait along one wall with their papers. The lounge serves them slowly.`,
    `Two officers in red and gold are speaking low. The table beside them is kept empty.`,
  ],
  pir: [
    `The bar is loud, dim and full. Everyone at the counter is armed.`,
    `Crews off three skiffs are drinking their shares. A card game has the back table.`,
    `Smoke, a cracked shutter, and a slate behind the bar with debts on it.`,
    `Somebody is singing at the far end and half the room has joined in.`,
    `A corsair's crew holds the long table. The door to the back room is shut.`,
    `The haven's fry stall is open by the door and the bar smells of it.`,
  ],
  none: [
    `The bar is busy with crews of every flag. The prices are on a slate.`,
    `Traders are doing sums on the counter. A Guild notice lists today's pad fees.`,
    `A long room by the pad. Dockers have one table and escort captains another.`,
    `Someone is selling a share in a hauler at the corner table. The job board is by the door.`,
    `Couriers come and go without sitting. The counter runs the length of the room.`,
    `The news feed is showing commodity prices and the whole bar is watching it.`,
  ],
  terran: [`Through the windows there are green hills and slow rain.`, `The door stands open to the pad and a wet wind.`, `Outside, a field runs right up to the landing apron.`],
  ocean: [`The floor moves a little. The whole port rides at anchor.`, `Spray hits the windows on the seaward side.`, `Nets are drying along the back wall.`],
  desert: [`Water is on the price list, above the beer.`, `Sand has drifted in under the door.`, `The shutters are closed against the glare.`],
  ice: [`Everyone keeps a coat on, and the stove is the busiest spot in the room.`, `There is frost on the inside of the windows.`, `Boots are steaming along the hearth.`],
  volcanic: [`The floor trembles now and then and the regulars lift their glasses.`, `The windows glow orange from the vents outside.`, `Ash on the sill has been swept into a neat line.`],
  gas: [`The floor is glass, with cloud going down a long way beneath it.`, `The station sways in the wind and the lamps sway with it.`, `New arrivals sit away from the windows.`],
  barren: [`No windows. There's only rock outside.`, `The air is recycled and tastes of metal.`, `Pressure doors at both ends, both shut.`],
  station: [`The bar is on the outer ring, where the spin is strongest.`, `A viewport shows the pads turning past.`, `The deck hums with the station's plant.`],
  _: [
    `A bar by the pad, with a counter, a job board and a few crews.`,
    `The room is half full. The bartender is watching the door.`,
    `Crews at the tables, a slate of prices, and a board of jobs.`,
    `A port bar like most others.`,
  ],
};
// The regulars. With a government known, the named people who drink there; otherwise anyone.
K['bar.patron'] = { by: 'gov',
  fed: [
    `Commander Bale has brought a loaf for the bar. He is tapping one foot under his stool.`,
    `Lieutenant Stroud: "They've put cheap fuel in my cutter again. It fouls the injectors in a week."`,
    `Lieutenant Kettering is reading the back of his own hand. "It says 'peppers'. Or 'patrols'. I wrote it in a hurry."`,
    `Sub-Inspector Tench has a card game going at the corner table for very small stakes.`,
    `Ensign Rudd: "Six ships cleared today. The record on my desk is nine."`,
  ],
  reb: [
    `Old Eben Loam is singing a haven song under his breath and picking lint off the man beside him.`,
    `Gus Thatcher is at the end of the bench with his dog. He has ordered the cheapest thing on the board.`,
    `Bess Yarrow: "I outran nine corsairs in the Late Frost last year. I was sick the whole jump, mind."`,
    `Abel Cotter is studying a chessboard with no one opposite. "The move came in the post. I'm thinking."`,
    `Old Joss is at the counter with a cup of weak tea. "It's twenty past. I'm due back aboard at half."`,
    `Militia Captain Harrow is asleep sitting up, with a book open on her knee.`,
  ],
  aur: [
    `Lucine Ambrel is drawing a map on a napkin for a petitioner. "That's the lamp. That's the gate. That's you."`,
    `Prefect Corvane has his cap on indoors and a plate of river fish in front of him.`,
    `Legate Hespar: "I have a tortoise older than the Archon. I intend that we both outlive him."`,
    `Under-Archon Solane is asleep in the corner chair. The stewards walk round her.`,
  ],
  pir: [
    `Gib Tolliver is at the end of the counter with a clock in pieces. "Mainspring. Somebody overwound it."`,
    `Little Nox is on a perch stool with an apple and a school primer. It is the middle of the night and she is the only one in the bar wide awake.`,
    `Odile Stang is winning at cards at the back table, and the regulars are letting her.`,
    `Captain Dry Sable: "Four more hauls and I've my pension share. I've been saying that for two years."`,
    `Smiling Dunn is reading a law book, with wool socks on four of his feet.`,
  ],
  none: [
    `Kit Sorrel: "I cleared two hundred on tools this week. Two hundred! Crane clears that in a day."`,
    `Factor Crane is re-tying the lashings on another captain's sample case, uninvited.`,
    `Lark Ashe is giving a hauler directions with two tendrils against the glass of the helmet. The hauler looks lost already.`,
    `Tobiah Kray is polishing his goggles and writing home. He's on the fourth page.`,
    `Dory Marsh is dealing cards at the back table. Her deckhand is watching her hands.`,
    `Kaz Rook is feeding the pad crows on the windowsill, the small kind that don't talk, and telling them about a fight.`,
    `Pax Rook is eating standing up, with one eye on the door.`,
  ],
  _: [
    `A hauler captain at the counter is telling anyone who'll listen which lane she was robbed on.`,
    `Two insurance assessors are drinking without talking.`,
    `A young pilot is buying drinks on the profit from a first cargo run.`,
    `An old spacer swears he crossed the Rift and came back. The regulars have heard it before.`,
    `A mechanic is drawing a drive coupling on the counter in spilt beer for a captain who isn't following.`,
    `A crew is dividing prize money at the next table, slowly and aloud.`,
    `A surveyor is selling a look at her charts for the price of a meal.`,
    `Three dockers are arguing about whether a Mule can carry more than she's rated for.`,
    `A liner steward is asleep with his head on a duty roster.`,
    `A woman at the end of the counter is writing a letter and counting the words.`,
  ],
};
// Whoever keeps the bar. Four lines in five tell the captain something useful about the place.
K['bar.tender'] = { by: 'gov',
  fed: [
    `Mr. Pell: "Listen. Customs scans for small arms and Dreamleaf on every Federation lane, so don't bring either in here."`,
    `Mr. Pell: "Your tab's eleven credits. I keep it in three copies and you may have the pink one."`,
    `Mr. Pell: "Patrols are thin toward the border this week. I had it from a lieutenant who drinks here."`,
    `Mr. Pell: "Buy the room a round and somebody will tell you where the prices are."`,
    `Mr. Pell: "A captain the Federation trusts gets money back at the yard. Ask at the harbour office what you're rated."`,
    `Mr. Pell: "The Navy's hiring for convoy escort again. It's on the board by the door."`,
    `Mr. Pell: "Easy does it with that door. The light off the pad makes me sneeze."`,
    `Mr. Pell: "If you're wanted, pay the fine at the office before you order. They check in here."`,
    `Mr. Pell: "There's a rush job on the board for medical supplies. It pays less if you're late."`,
    `Mr. Pell sets your glass on a paper coaster, square to the edge of the counter. "It's the same as last time, I wrote it down."`,
    `Mr. Pell: "I served an admiral once who checked all three copies of his tab and never tipped."`,
    `Mr. Pell: "Lieutenant Kettering was in. He says the raiders are working the nebula lanes, close in."`,
    `Mr. Pell: "The outfitter's two doors down. They'll not sell you the restricted gear until your standing's up."`,
    `Mr. Pell is on the roof steps with a heel of bread. "It's for the gulls. They expect it at four."`,
  ],
  reb: [
    `Ma Hobbs: "First things first. Have you eaten? There's barley stew, and it's two credits."`,
    `Ma Hobbs: "The militia looks in every hold for rifles and leaf. Don't carry either past them."`,
    `Ma Hobbs: "Grain's cheap here after harvest. Take it somewhere that's had a bad year."`,
    `Ma Hobbs: "Raiders have been at the outer farms again. The militia pays for every one put down."`,
    `Ma Hobbs: "Folk out here remember who helped. Do a job or two for the farms and prices come down for you."`,
    `Ma Hobbs: "There's a convoy forming for the harvest and they want an armed ship with it."`,
    `Ma Hobbs: "Your tab's nine credits, mate. I mean, it'll keep till you've sold your cargo."`,
    `Ma Hobbs: "Eben Loam's asked me again. I said yes in the spring and he went off to sell beans."`,
    `Ma Hobbs: "If you find Gus Thatcher out of fuel somewhere, he owes me forty and a pie dish."`,
    `Ma Hobbs puts a bowl in front of you and goes back to the stove. She hasn't sat down since you came in.`,
    `Ma Hobbs: "Buy a round and the haulers will tell you where things are selling, whether you ask or not."`,
    `Ma Hobbs: "Medicine and machinery fetch the most out here. We make everything else ourselves."`,
    `Ma Hobbs: "Speaker Fallow's looking for a captain the farms can trust. I mean, it might be you."`,
    `Ma Hobbs: "No drunks in here. I've thrown out two this week and I enjoyed it more than I should."`,
  ],
  aur: [
    `Steward Ilvane: "The Court searches every outsider for relics on the way out. Don't buy one, whoever offers."`,
    `Steward Ilvane: "Luxuries sell well here, and metals. The tithe comes off before you see a credit."`,
    `Steward Ilvane: "It's too quiet in here. They like it that way and I don't, so tell me anything."`,
    `Steward Ilvane: "Outsiders may use this lounge and the street outside. Past the second lamp you need a Writ."`,
    `Steward Ilvane: "The Court sells its good outfits only to captains it knows. Do its errands and it will know you."`,
    `Steward Ilvane: "Like I said to the Prefect, a hull wants some red on it. Was that yours on the pad?"`,
    `Steward Ilvane: "A Court officer will duel the largest ship in any fight. If that's you, be ready."`,
    `Steward Ilvane: "Lucine Ambrel has the corner table. She sells court news, and most of it's true."`,
    `Steward Ilvane: "I taught school for nine years. Children are noisy, and I miss it. What will you have?"`,
    `Steward Ilvane pours without being asked and goes on talking. The other tables are silent.`,
    `Steward Ilvane: "Legate Vantis is asking after outsider captains. Go on, then, ask me why."`,
    `Steward Ilvane: "Fuel is dear at Court ports. Fill your tanks before you cross the border."`,
    `Steward Ilvane: "The lamps at the jump points are never put out. Don't fly close to one."`,
    `Steward Ilvane: "Buy the room a round, if you like. The officers will pretend not to accept, and then they'll talk."`,
  ],
  pir: [
    `Three-Finger Cass: "Pay first, pilot, and then I'll like you."`,
    `Three-Finger Cass: "Arms, leaf and relics all sell here, and no one at this pad looks in your hold."`,
    `Three-Finger Cass: "The crews stop robbing you once you've bought in. It's done here, at the haven, and it isn't cheap."`,
    `Three-Finger Cass: "Look, if you've bought in, don't go shooting pirates. They take the ticket back."`,
    `Three-Finger Cass: "Tallow's in the back room if you've something that can't be sold elsewhere. She pays half."`,
    `Three-Finger Cass: "The kings are taking tolls on every lane this season. Carry the money or carry guns."`,
    `Three-Finger Cass: "Tell you what. Carry a paper letter to Orla Rusk for me and the next round's mine."`,
    `Three-Finger Cass is eating behind the counter. She waves a fork at an empty stool and goes on chewing.`,
    `Three-Finger Cass: "I cooked for Grandmother Nox eleven years. She still writes, on paper."`,
    `Three-Finger Cass: "There's escorts for hire at the far table. They're paid by the day and they leave if you miss one."`,
    `Three-Finger Cass: "A patrol got as far as the outer beacon last week. Three skiffs didn't come home."`,
    `Three-Finger Cass: "Fuel's watered here. We all know it, and it still gets you one jump."`,
    `Three-Finger Cass: "Rusk keeps the Table. If you want work from the captains, it goes through her."`,
    `Three-Finger Cass: "No drunks. I threw one through that shutter and I'm still paying for the shutter."`,
  ],
  none: [
    `Dunmore: "Three credits a word, visitor. That was seven words. It's a joke, and it's also the price."`,
    `Dunmore: "No customs here. The Guild takes its fee at the pad and that's the whole of the law."`,
    `Dunmore: "Prices at a free port move every hour. Check the board before you unload."`,
    `Dunmore: "The Guild's militia leaves you alone unless you're an outlaw. Then they're paid by the head."`,
    `Dunmore: "Buy the room a round and you'll get a lead. I take, er, a small share of the round."`,
    `Dunmore: "Underwriter Hythe is in on Guild days. She's the one to see about work that pays in seals."`,
    `Dunmore: "Escort captains drink at the back. They charge by the day, a share of what your own ship's worth."`,
    `Dunmore: "Insurance pays for a lost ship, less the excess. The cargo's on you."`,
    `Dunmore: "Don't call me sir. I've hives on the roof, if you want to see bees."`,
    `Dunmore: "Lowry was in. We did bird lists. She's two ahead and I don't believe the heron."`,
    `Dunmore draws the drink and writes a figure on the slate. Dockers at the long table are drinking at cost.`,
    `Dunmore: "Kit Sorrel was in, buying nothing and talking about her profits. Crane sat two stools down and smiled."`,
    `Dunmore: "Lark Ashe sells tips at the end of the counter. Good ones, mostly, and bad directions."`,
    `Dunmore: "A courier will sell you a location for cash. I'd pay, they don't lie about wrecks."`,
  ],
  _: [
    `The bartender: "Buy the room a round and somebody will talk."`,
    `The bartender: "The job board's by the door. Rush jobs pay less if you're late."`,
    `The bartender wipes the counter and asks what you're carrying.`,
    `The bartender: "Escorts hire by the day. Ask at the back table."`,
  ],
};

// Rumours. The sim knows the facts; these are the people who pass them on.
K['rumour.price'] = [
  `A hauler at the counter: "{cargo|Goods} are fetching {amount} on {planet|a port up the lane}, {nWord|a few} jump{s|s} off."`,
  `A trader: "{planet|One port up the lane} is paying {amount} for {cargo|goods}."`,
  `A docker: "I loaded {cargo|goods} for {planet|a port nearby} all week. They're paying {amount} there."`,
  `A broker: "{cargo|Goods}, {amount} a ton at {planet|a port nearby}. That's the best price inside {nWord|a few} jump{s|s}."`,
  `A hauler: "Sold {cargo|goods} at {planet|a port up the lane} for {amount} yesterday. They wanted more."`,
  `A courier: "If you've {cargo|goods} aboard, {planet|a port nearby} is the place for it, at {amount}."`,
  `A purser on leave: "{planet|A port up the lane} is short of {cargo|goods} and paying {amount}."`,
  `A trader: "The price of {cargo|goods} at {planet|a port nearby} is {amount}. I'd go myself if I'd a hold free."`,
  `A trader: "Prices are better up the lane than here. Check the board before you sell."`,
];
K['rumour.event'] = { by: 'event',
  famine: [`A hauler: "There's hunger on {planet|a world out that way}. They'll pay well for food and water."`, `A relief pilot: "{planet|A world nearby} is starving, in {system|the next sector}. Take food if you've any."`],
  boom: [`A broker: "{planet|A world} in {system|the next sector} is building. Metal and equipment sell high there."`, `A docker: "Everything with bolts in it is going to {planet|a world out that way}."`],
  festival: [`A steward: "Festival on {planet|a world out that way}, a week of it. Luxuries are selling over the odds."`, `A trader: "{planet|A port nearby} is having its festival. Take luxury goods."`],
  outbreak: [`A medic: "Sickness on {planet|a world out that way}. The clinics are out of supplies."`, `A hauler: "{planet|A port nearby} is paying high for medical supplies. There's an outbreak."`],
  glut: [`A farmer: "They grew too much on {planet|a world out that way}. Food's going cheap."`, `A trader: "Buy food at {planet|a port nearby}. The harvest came in double."`],
  shortage: [`A tug pilot: "{planet|A port} in {system|the next sector} has run short of reactor fuel."`, `A hauler: "Fuel's rationed at {planet|a port nearby}. They're paying well for it."`],
  blockade: [`A hauler: "Raiders have {planet|a port out that way} ringed. Prices are high there, and so is the bounty."`, `A militia pilot: "{planet|A port nearby} is blockaded. They'll pay whoever breaks it."`],
  _: [
    `A trader: "Something's changed at {planet|one of the ports} in {system|the next sector}. I didn't hear what."`,
    `A hauler: "Prices have moved up the lane."`,
    `A docker: "There's news from {planet|a port nearby}, and it's about prices."`,
  ],
};
K['rumour.haven'] = [
  `A hauler: "Steer wide of {system|that system}. The Rim crews winter there."`,
  `A trader: "There's a haven in {system|a system nearby}. They sell what no lawful port will."`,
  `A smuggler: "You want arms or leaf without a stamp on it? {system|There's a haven} for that."`,
  `A militia pilot: "{system|That system} is a pirate nest. Go armed or go as a friend."`,
  `A courier: "I don't deliver to {system|that system}, it's a haven."`,
];
K['rumour.weak'] = [
  `A mercenary: "{planet|A small world nearby} has let its militia go to seed. A hard captain could make it pay tribute."`,
  `A hauler: "{planet|A world nearby} has two patrol boats and one's on blocks."`,
  `A trader: "There's no one defending {planet|a small port nearby}. I'm only saying what I saw."`,
  `A pirate: "{planet|A small world out that way} would pay tribute to anyone with a warship."`,
];
K['rumour.rival'] = [
  `The bartender: "{rival|Your rival} was asking after you. Says the score's {wonWord|level} to {lostWord|level}."`,
  `The bartender: "{rival|That other captain} was in last week, asking which way you'd gone."`,
  `A hauler: "{rival|Somebody} bought a new gun and said it was for you."`,
  `The bartender: "{rival|Your rival} left word. Same stake as last time, whenever you like."`,
  `A docker: "{rival|That captain you duel} refitted here. New shields."`,
];
K['rumour.talk'] = [
  `A hauler: "Quiet lanes this week."`,
  `A trader: "Buy cheap, sell dear and don't fly what you can't afford to lose."`,
  `An old pilot: "They say the Rift's wider than it was, and they said it when I was a boy."`,
  `A militia pilot: "Raiders go for the freighters first. Stay near a patrol if you're loaded."`,
  `A purser: "Fuel's free on landing at any pad. It's range you're short of, never money."`,
  `A mechanic: "A hit from astern does more damage. Don't let them get behind you."`,
  `A gunner: "When your shields drop, break off and let them come back, it's quicker than repairs."`,
  `A broker: "A famine or a festival lasts ten minutes or so. If you hear of one, go straight there."`,
  `A surveyor: "Cartographers pay for every system you chart, and more in a nebula."`,
  `A smuggler: "Black markets pay half again over honest trade, when customs doesn't catch you."`,
  `A docker: "An outlaw's name mends in time, or you can pay it off at the harbour office."`,
  `A trader: "A charter from one of the powers gets you their restricted gear. You earn it with four jobs."`,
  `An old pilot: "There's a story that somebody came through the Rift once in a Wren, alone."`,
  `A hauler: "There's an inspector called Prynne on this lane. There was one on my last lane too."`,
  `A liner steward: "The Aurelians keep a lamp lit at every jump point. Ask them why and they change the subject."`,
  `A mercenary: "A small world with no yard will pay tribute if you beat its defence wing."`,
  `A courier: "Nothing new today."`,
  `A pilot: "A blind jump saves you the lane, costs double fuel, and sometimes cracks the hull."`,
];
// An escort captain for hire, at the bar.
K['bar.hire'] = [
  `"{name|My ship} is fast and paid up. {amount|The usual rate} a day and she's yours."`,
  `"I keep my guns clean and I follow orders. {amount|The usual rate} a day."`,
  `"You look like you could use a second ship. {amount|The usual rate} a day."`,
  `"I've flown escort for nine captains and lost none of them. {amount|The usual rate} a day."`,
  `"{amount|The usual rate} a day, and I buy my own fuel."`,
  `"A {hull|warship}, a full crew and no other contract. {amount|The usual rate} a day."`,
];

// ================================================================================ the recurring few
// The Chandler, in the back room of a haven or behind a black market.
K['cast.fence'] = [
  `Nessa Tallow runs a finger down your manifest, reading under her breath. "Six of these aren't machine parts. Half price for the six."`,
  `Nessa Tallow: "I pay half. That's what stolen goods fetch, here or anywhere."`,
  `Nessa Tallow: "Relics, leaf and small arms. Every government bans them and every governor buys them."`,
  `Nessa Tallow: "Stack it by the door with the labels out. I don't open unlabelled crates."`,
  `Nessa Tallow: "Take leaf to the lawful worlds and arms to the farms. Relics go anywhere but the Empire."`,
  `Nessa Tallow: "Customs fines you a share of the cargo's worth and takes the cargo too. Price that in."`,
  `Nessa Tallow: "I can't read a chart. Draw me where you got this and I'll tell you what it's worth."`,
  `Nessa Tallow: "Mark me, a patrol that closes on you for no reason has scanned your hold."`,
  `Nessa Tallow weighs a crate in both hands and names a figure. She doesn't smile until you take it.`,
  `Nessa Tallow: "That repaint doesn't match your hull, sunshine. Customs notices that sort of thing."`,
];
K['cast.inspector'] = [
  `Inspector Prynne: "Prynne, Meridian Customs. I've just been transferred to this lane."`,
  `Inspector Prynne: "I've a note about a {ship|ship like yours}. It's in my hand and I don't recall writing it."`,
  `Inspector Prynne: "You think we've met. People often do. I assure you I'm new here."`,
  `Inspector Prynne: "Your manifest's in order. That usually means somebody worked hard on it."`,
  `Inspector Prynne: "Arms and Dreamleaf are what we look for. Declare them and the fine's smaller."`,
  `Inspector Prynne: "One moment. My bootlace has gone again."`,
  `Inspector Prynne: "I'm ill after every jump, and this posting is nothing but jumps."`,
  `Inspector Prynne: "If you're stopped, submit. Running costs you more with us than the fine does."`,
];
// ---------------------------------------------------------------------------------------- the crew
// Imber reports on the ship, Lowry on the books. Every quote says who is speaking.
K['crew.engineer'] = { by: 'order',
  trader: [
    `Imber: "So the hold's at full load and the frames are taking it. I checked all six this watch."`,
    `Imber: "Every ton in that hold is a ton I have to push, so the drive's running two points hot."`,
    `Imber: "The cargo lift's sticking on the port rail. It'll do until the next pad."`,
    `Imber: "We're burning more fuel per jump with this load, though not much more."`,
  ],
  explorer: [
    `Imber: "The scanners draw more power than the guns do. I've rerouted from the galley heater."`,
    `Imber: "Another system with no yard, and I'm down to two spare couplings."`,
    `Imber: "The survey array's running clean. Don't let anybody touch the calibration."`,
    `Imber: "So that last artifact hums, and I've put it at the far end of the hold from the reactor."`,
  ],
  hunter: [
    `Imber: "That last hit was on the plate I welded yesterday, and the weld held."`,
    `Imber: "The turrets are fine. It's the coolant behind them I'm watching."`,
    `Imber: "So I've three plates to replace and two in store. Mind the port side."`,
    `Imber: "The shield generator wants an hour's rest between fights and it isn't getting one."`,
  ],
  _: [
    `Imber: "The port drive's knocking. I've told her I'm sorry and now I'm telling you."`,
    `Imber: "She'll hold. I've been round every seal twice."`,
    `Imber: "So the coolant pump's on its last month. I'd like a new one at the next yard."`,
    `Imber is on his crate by the reactor with the casing off. The lights flickered twice and came back.`,
    `Imber: "Whoever ate on my engine deck left crumbs in the intake grille."`,
    `Imber: "Reactor's steady. I'm taking the rod down to the pad edge at the next ocean world."`,
  ],
};
K['crew.mate'] = { by: 'order',
  trader: [
    `Lowry: "We made four percent on that last leg, Cap, after fuel."`,
    `Lowry: "The manifest and the hold agree. I counted the crates myself."`,
    `Lowry: "Fuel receipts from the last three ports don't add up. I'm short eleven credits somewhere."`,
    `Lowry: "The next port pays better for what we're carrying, so I'd not sell here."`,
  ],
  explorer: [
    `Lowry: "That's another system on the chart. The cartographers pay by the system."`,
    `Lowry: "Nothing's been logged out here before us, and it doesn't pay till we're back in port."`,
    `Lowry: "I've a new bird for the list from that last world, a grey one with a long bill."`,
    `Lowry: "Survey data's backed up in two places. Some weeks it's worth more than the ship."`,
  ],
  hunter: [
    `Lowry: "Bounties are paying on time. The Federation's a week faster than the Colonies."`,
    `Lowry: "We've spent more on plating this month than on fuel."`,
    `Lowry: "The crew's due prize shares on the last three kills, and I've worked them out."`,
    `Lowry: "There's a warrant out on that hull we passed. I checked it against the list."`,
  ],
  _: [
    `Lowry: "The crew's paid, the ship's fuelled and we owe nothing at this port."`,
    `Lowry: "Short version, Cap: we're in credit. The long version's in the book."`,
    `Lowry: "I've balanced the accounts for the month, and we're a little ahead."`,
    `Lowry: "Watch bill's posted. Pip has the middle watch again and has complained."`,
    `Lowry: "I'm keeping a lamp lit in the aft hold. Put it down to stores."`,
    `Lowry: "Imber's been at my wire again. Buy the man a spool at the next pad."`,
  ],
};
// A quiet watch, in the log. The rest of the crew are heard here.
K['muse'] = [
  `Quiet watch. Nothing on the scanner but the lane beacons.`,
  `A quiet run. The drive's steady and the hold's secure.`,
  `Nothing to report this watch.`,
  `Halfway between ports, with fuel as planned.`,
  `Joss: "Supper's at six, master. It's barley soup again."`,
  `Joss bought a lottery ticket at the last pad. He says he's getting off if it comes up.`,
  `Pip has repainted the hull stripe. It's straighter than the last one.`,
  `Pip: "Do us a favour and don't tell Joss about the sugar."`,
  `Brisk: "Turrets are greased and loaded. I've a model to paint, if I can have the mess table."`,
  `Brisk did his customs-officer voice at supper. Pip laughed until the soup went cold.`,
  `Watch changed without incident. The middle watch reports a hauler passing two lanes over.`,
  `Checked the stores. We're good for three weeks on everything but tea.`,
  `The old shuttle seems a long time ago. It was about a week.`,
  `Joss has whittled the crew a spoon each. Mine has a bird on the handle.`,
  `Joss is moulting and has shut himself in the dry store. Supper is cold tonight, and we don't remark on it.`,
  `Joss knocked twice on the galley hatch before he came in, as his people do, though it's his own galley.`,
  `Joss lost the tip of a claw in the mincer. He says it will be back by spring and has not mentioned it since.`,
  `Pip stitched the ship's name on my cuff while I slept, and neatly.`,
  `A liner passed with her saloon lit. Somebody waved from a window.`,
  `Brisk: "Port turret's tracking slow. I'll have it stripped by the next watch."`,
  `Joss: "It's ten to six. Wash your hands, all of you."`,
];

// =================================================================================== title and Rift
// On the title screen: things people in this galaxy say.
K['epigraph'] = [];
// One line under a milestone: what happened and what it gives. No themes.
K['banner'] = { by: 'milestone',
  hull: [`A bigger ship: more hold, more guns, more bays.`, `New hull bought. The crew is moving in.`, `New flagship. Outfits you can still carry have been moved across.`],
  rating: [`Combat rating raised to {rank|the next rank}.`, `{rank|A new rating}. Bounty boards offer more to a higher rating.`, `Rating up, earned by kills.`],
  chart: [`More of {galaxy|the galaxy} is charted.`, `New systems on the chart. Cartographers pay for the data.`, `Another stretch of {galaxy|the galaxy} surveyed.`],
  fortune: [`The purse has passed another mark.`, `Enough saved for the next hull.`, `A new high for the purse.`],
  rift: [`The Rift has opened at the edge of the chart.`, `You can cross the Rift now. Legacy Stars come with you and the rest stays.`, `The Rift is open. Crossing starts a larger, harder galaxy.`],
  story: [`Story job done. The next one will be offered at a bar.`, `That act is finished. Look for the client at a bar.`, `One more act complete.`],
  galaxy: [`A new galaxy. You start in a Wren Shuttle with your Legacy bonuses.`, `Arrived in {galaxy|a new galaxy}: larger, with harder pirates.`, `New galaxy. The chart is blank and the same five powers hold it.`],
  bay: [`A bay fitted.`, `New bay fitting installed and tested.`, `One more turret or module on the hull.`],
  charter: [`Charter granted: better terms in their ports, and their restricted gear.`, `A charter. Their outfitters will sell you the restricted gear now.`, `String complete. The charter is yours.`],
  tribute: [`A world now pays you tribute every day.`, `Tribute agreed. It is paid daily until the world revolts.`, `A world has yielded to you.`],
  capture: [`A ship captured. Sell her, keep her as an escort, or fly her.`, `A prize taken intact.`, `Boarders hold a new ship.`],
  _: [`Logged.`, `Done, and in the log.`, `Milestone reached.`],
};
// The crossing itself. By the trait of the galaxy arrived in.
K['rift.cross'] = { by: 'trait',
  settled: [`You have crossed the Rift. This galaxy is settled: patrolled lanes and steady trade.`, `Across. Ordinary space on this side: the five powers, quiet lanes, a Wren Shuttle under you.`, `New galaxy, settled space. You start in a Wren Shuttle with your Legacy bonuses.`],
  war: [`You have crossed the Rift. This galaxy is at war: raids on the lanes, and convoys pay more.`, `Across, into open war. Federation and Colonial space are raided, and the yards charge a levy.`, `New galaxy, at war. Expect raids, and better pay for escort work.`],
  nebula: [`You have crossed the Rift. This galaxy is full of nebulae: short scanner range, ambushes, and better pay for surveys.`, `Across, into dust. Pirates ambush from close in here, and survey data sells for more.`, `New galaxy, dense nebulae. Scan before you commit to a lane.`],
  plague: [`You have crossed the Rift. The grey fever is in this galaxy: quarantine fees, and medicine sells high.`, `Across, into fever country. Plague worlds charge to land, and passengers pay to leave them.`, `New galaxy, with plague. Carry medical supplies.`],
  sparse: [`You have crossed the Rift. Lanes are thin here: jumps cost more fuel and take longer, and haulage pays for it.`, `Across, into thin lanes. Fewer pirates, longer jumps, better freight rates.`, `New galaxy, sparse. Fit a fuel tank early.`],
  lawless: [`You have crossed the Rift. Pirate kings hold this galaxy: more havens, fewer patrols, more tolls, richer bounties.`, `Across, into the pirate kingdoms. Expect tribute demands, and good pay for hunting.`, `New galaxy, lawless. Bounties are rich and patrols are few.`],
  _: [`You have crossed the Rift. The fleet and the purse stayed behind, and your Legacy Stars came through.`, `Across. You are in a Wren Shuttle, fuelled, in a larger galaxy than the last.`, `A new galaxy. You keep your Legacy bonuses and start the rest again.`],
};
K['rift.open'] = [
  `The Rift has opened past the last charted star. You can cross when you are ready.`,
  `The Rift is open. Crossing keeps your Legacy Stars and starts a larger, harder galaxy.`,
  `The Rift opens when the galaxy's story is finished, or when most of the chart is filled and you fly a Leviathan.`,
];
// The insurer writes.
K['letter.insurance'] = [
  `Dear Captain. We regret the loss of your {ship|vessel}. A replacement awaits you at {planet|the nearest suitable port}. Your premium has been adjusted to reflect your enthusiasm.`,
  `Dear Captain. Claim approved: {amount} deducted. We note this is not your first. We look forward, with mixed feelings, to your continued custom.`,
  `Dear Captain. Your {ship|ship} is confirmed a total loss. Your cargo was not covered. Your survey data was not covered. Your pride was never insurable.`,
  `Dear Captain. Please find enclosed one {hull|hull}, as per policy. Kindly attempt to return this one.`,
  `Dear Captain. Our assessor reports the wreck "thoroughly destroyed", and wishes us to pass on his professional admiration.`,
  `Dear Captain. The Lane Mutual Assurance Society has paid out on your vessel. The Society's directors have asked to be told what you do for a living.`,
  `Dear Captain. Replacement hull delivered. {n|Some} of your outfits could not be covered from the purse and have been left off. We are sorry. Not financially.`,
  `Dear Captain. Your escape pod performed to specification. So, we regret, did the enemy.`,
  `Dear Captain. We insure against piracy, collision and acts of war. We are considering a fourth category for you alone.`,
  `Dear Captain. Enclosed: one ship, one receipt, and a pamphlet entitled "Running Away: A Guide for the Policyholder".`,
];
// Coming back to the game after time away.
K['welcome.back'] = { by: 'span',
  minutes: [`Back after a few minutes. The ship held her course.`, `A few minutes away. Nothing to report.`, `Welcome back. Nothing has changed.`],
  hours: [`Welcome back. A few hours of trading are in the log.`, `Some hours away. The ship kept working, and the purse is up.`, `Back after a few hours. The log has the details.`],
  day: [`Welcome back. A full day is in the log: ports made, cargo sold, some fighting.`, `A day away. The ship is on course and has earned in your absence.`, `Back after a day. The log is up to date.`],
  days: [`Welcome back. Several days are in the log.`, `Days away. The ship kept trading, and the purse shows it.`, `Back after several days. Offline earnings have been added.`],
  long: [`Welcome back after a long absence. Offline earnings have been added, up to the limit.`, `A long time away. The log covers the most recent part.`, `Back after a long while. The ship is where she should be.`],
  _: [`Welcome back. The crew kept the {ship|ship} flying.`, `Welcome back. The log is up to date.`, `Welcome back. Lowry has had the watch.`],
};

// ========================================================================================= places
// What the title card says under a system's name: a margin note from Brant's guide. One plain clause.
K['system.card'] = { by: ['gov', 'trait'],
  fed: [`Federation space. Customs scans on this lane.`, `Patrolled lanes. Keep your papers ready.`, `Federation system. No arms or Dreamleaf.`, `Safe lanes, fixed fees.`, `Meridian law applies here.`, `Patrol base nearby.`],
  reb: [`Colonial space. Militia checks for rifles and leaf.`, `Farm worlds. Food is cheap here.`, `Colonial system. Thin patrols.`, `Militia on call.`, `Free Colonies. Fair prices on seed and grain.`, `Harvest traffic on the lanes.`],
  aur: [`Aurelian space. Keep to the marked lane.`, `The Court's lanes. Relics stay here.`, `A lamp at every jump point.`, `Outsiders are searched on the way out.`, `Aurelian system. Fuel is dear.`, `Court frigates on station.`],
  pir: [`Rim space. No patrols.`, `Pirate lanes. Carry the toll or carry guns.`, `A haven is near.`, `Tolls likely.`, `Rim system. Black market at the haven.`, `Watch the jump point.`],
  none: [`Free port system. Guild fees only.`, `No flag here. Mixed traffic.`, `Independent space. No customs.`, `Prices move fast here.`, `Harbour Guild lanes.`, `Hired militia, no patrol.`],
  settled: [`Quiet lanes.`, `Steady traffic.`, `Well-charted space.`, `Settled space.`, `Regular patrols and trade.`],
  war: [`War zone. Raids on the lanes.`, `Convoys pay more here.`, `Debris on the lane.`, `Both fleets are active.`, `War levy at the yards.`],
  nebula: [`Nebula. Scanner range is short.`, `Dust. Good for ambush.`, `Survey data is worth more here.`, `Thick cloud on the lanes.`, `Pirates lie cold in the dust.`],
  plague: [`Quarantine buoys.`, `Grey fever. Fees at every port.`, `Medicine sells high.`, `Fever country.`, `Passengers pay to leave.`],
  sparse: [`Long jumps. Watch your fuel.`, `Thin lanes.`, `A long way between stars.`, `Haulage pays more out here.`, `Few ships, few pirates.`],
  lawless: [`A pirate kingdom. Tolls on the lane.`, `No patrols. Rich bounties.`, `Kings' space.`, `More havens than ports.`, `Toll ships at the jump point.`],
  _: [`A quiet system.`, `Nothing unusual.`, `Open lanes.`, `A pad and a market.`, `Clear space.`],
};

who('hail.tribute', { who: { by: 'tier', 1: ['gib', 'mags', 'nox'], 2: ['sable', 'gib', 'nox'], 3: ['kell'], 4: ['dagny', 'dunn'], 5: ['gnox'] },
  crowd: { by: 'tier', 1: 'pir.low', 2: 'pir.low', 3: 'pir.captain', 4: 'pir.captain', 5: 'pir.warlord', _: 'pir.low' }, named: 0.5 });
crowd('pir.low', 'hail.tribute', {
  _: [
    `"Cut your drive. It's {amount} to pass and we've guns on you."`,
    `"{amount} and you keep the cargo. Say no and we take both."`,
    `"Toll's {amount}. Send it across and we're gone."`,
    `"Heave to. We want {amount}, not your ship."`,
    `"This lane costs {amount} today. Pay up and fly on."`,
    `"{amount}, and be quick. There's a patrol due through {system|here}."`,
    `"We've counted your guns and we've got more. It's {amount}."`,
    `"Hand over {amount} and no one's hurt on either ship."`,
    `"You're a long way from a patrol. {amount} gets you the rest of the way."`,
    `"We'll take {amount} and leave the hold alone. That's the offer."`,
  ],
  gruff: [
    `"Pay {amount} or we start with your engines."`,
    `"{amount}. I'm not asking a second time today."`,
    `"Drive off and purse open. {amount}."`,
  ],
  nervous: [
    `"It's {amount}. Please just send it, we don't want a fight any more than you do."`,
    `"{amount} and we'll go, I swear we'll go."`,
    `"Don't do anything sudden. It's {amount} and that's all we're after."`,
  ],
  cheery: [
    `"Morning! It's a robbery. {amount} and you're on your way."`,
    `"{amount} today, and that's cheaper than last week."`,
    `"Good haul you've got there. {amount} and it stays yours."`,
  ],
  weary: [
    `"{amount}. You're the third ship today and I'd like this one to go easier."`,
    `"We haven't eaten since {system|the last system}. {amount}, or whatever you can send."`,
    `"Reactor's failing and the crew want paying. {amount}."`,
  ],
});
crowd('pir.captain', 'hail.tribute', {
  _: [
    `"This lane's under my guns. Passage is {amount}."`,
    `"{amount} and you leave with your cargo and your hull."`,
    `"I could take the ship. I'd sooner take {amount} and save the ammunition."`,
    `"You're inside my range and outside any patrol's. {amount}."`,
    `"Stand to and send {amount}. My wing holds fire while you do."`,
    `"The rate for a {ship|hull like yours} is {amount}. It's the same for everyone."`,
    `"{amount} buys you this lane for the day."`,
    `"Send {amount} and I'll call my gunners off."`,
    `"I've four ships round you in {system|this system}. {amount} and they stay where they are."`,
  ],
  gruff: [
    `"{amount}. Refuse and you're salvage by the next watch."`,
    `"I don't bargain with freighters. {amount}."`,
  ],
  nervous: [
    `"{amount}, and let's keep this short. I've seen patrol lights in {system|this system}."`,
    `"We both fly away from this if you send {amount} now."`,
  ],
  cheery: [
    `"Good day to you. It's {amount}, and my regards to whoever insures you."`,
    `"{amount}, and I'll even tell you which lanes my friends are working."`,
  ],
  weary: [
    `"{amount}. I've a ship to mend and a crew that hasn't been paid since the last haven."`,
    `"Twenty years I've done this. {amount}, and spare us both the chase."`,
  ],
});
crowd('pir.warlord', 'hail.tribute', {
  _: [
    `"You're under a dreadnought's guns. {amount}."`,
    `"{amount} to cross my space. It's the same price I charge a fleet."`,
    `"Send {amount}. I've a schedule and you're a small part of it."`,
    `"My gunners have you ranged already. It's {amount} to stand them down."`,
    `"This sky is mine out to the last beacon. {amount} for passage."`,
    `"{amount}. Pay it and you're off my list for the day."`,
  ],
  gruff: [`"{amount}, now. I don't hold forty guns ready for long."`],
  nervous: [`"{amount}, and quickly. There's a fleet behind me that I'd rather you didn't meet."`],
  cheery: [`"Welcome to my lanes. It's {amount}, and you may tell the others I was civil."`],
  weary: [`"{amount}. I've taken tolls here since before your ship was laid down."`],
});
say('gib', 'hail.tribute', [
  `"This is the Short Straw. The toll's {amount}. Send it over and we'll stand off."`,
  `"We've four guns on you and the captain wants {amount}, so I'd just pay it."`,
  `"Toll for this lane is {amount}. I don't set it, I only work the comm."`,
  `"{amount} and you can go. The captain's watching me do this, so please don't argue."`,
  `"Look, it's {amount}. She wanted double and I talked her down before I opened the channel."`,
  `"Cut your drive and send {amount} across. I've been on watch nineteen hours and I'd like this to be quick."`,
  `"Short Straw to the {ship|freighter}. {amount} gets you through {system|here} with your cargo still aboard."`,
  `"It's {amount}, Cap. Pay it and that's that."`,
  `"Mags says I'm to sound frightening. It's {amount}, and I'm too tired to manage frightening."`,
]);
say('mags', 'hail.tribute', [
  `"Short Straw. I'm her captain. {amount} and you keep the cargo."`,
  `"You're in my lane. It's {amount} to cross it today."`,
  `"See, I've a crew to pay this week. {amount} covers them."`,
  `"{amount}. Don't haggle with me, I've had better ships than yours pay more."`,
  `"Cut your drive. The toll's {amount} and my gunner's already picked her spot."`,
  `"This is. The Short Straw. {amount}. Gib will, Gib, tell them the rest."`,
]);
say('nox', 'hail.tribute', [
  `"GUNS ARE ON YOU. The captain says {amount} and then we leave you alone."`,
  `"I'm the gunner. I'm told to say it's {amount} or I open fire, so please send it."`,
  `"It's {amount} for the lane. I've about ten guns here. It's four, honestly, but all four work."`,
  `"Please pay the {amount}. When these fire the whole skiff shakes and every feather I have stands up."`,
  `"You've been warned, as ordered. {amount} and I can stand the guns down."`,
  `"{amount}, master. I checked manifests for Customs once and yours wouldn't have got past me."`,
]);
say('sable', 'hail.tribute', [
  `"Toll Bridge here. {amount} and you fly on with everything else you're carrying."`,
  `"I take a toll and I leave the cargo. Today the toll's {amount}."`,
  `"Thing is, I'm four hauls short of my pension share. {amount} makes it three."`,
  `"{amount} for passage through {system|this system}. I don't strip holds, it's a waste of good freight."`,
  `"Send {amount} and I'll have my crew at the haven fair by tonight."`,
  `"Put your face on the screen when you answer. My comm's bad and I read lips. It's {amount}."`,
  `"Good captain, it's {amount}. It's a living, and I'd sooner take it without firing."`,
]);
say('kell', 'hail.tribute', [
  `"A toll, {amount}, and it's less than your hold is worth. Kell, of the Polite Request."`,
  `"I make your cargo four dozen tons, and I've rounded that down. {amount} and I'm out of your way."`,
  `"Now. {amount}. I ask once and I ask low, so there's no call to bargain."`,
  `"This lane's mine through the end of the month. Passage is {amount}."`,
  `"{amount}. It isn't for me. I've a crew of forty, and every share is counted out before I see mine."`,
  `"Your port plating's a different grey from your starboard. It'll cost you {amount} either way."`,
  `"{amount}, mate, God's honest, and that's under what the last captain paid."`,
]);
say('dagny', 'hail.tribute', [
  `"This is the outer picket. ... {amount} to pass, and you don't go beyond the third beacon."`,
  `"{amount}. ... That's the Warlord's rate for this lane and I don't set it."`,
  `"Send {amount} and keep to the marked lane. ... My gunners fire on anything that leaves it."`,
  `"Listen. ... I'd rather take {amount} off you than a wing off your ship."`,
  `"You'll have to speak up when you answer. ... The toll is {amount}."`,
  `"If it please, chief, {amount}. ... Then go round by the lit beacons."`,
]);
say('dunn', 'hail.tribute', [
  `"The King's toll is {amount}. I collect it, I don't set it."`,
  `"{amount}, by order of the Toll King. You may ask for a receipt under haven law."`,
  `"Hesk takes {amount} from every hull on this lane, and today that's you."`,
  `"It's {amount}. That's good plating you're carrying, and if it were mine to say I'd take the plating."`,
  `"Pay the {amount} and I can get off this deck. I'm a week off a moult and everything aches."`,
  `"{amount}, visitor. Be told, the King's gunners are less patient than I am."`,
]);
say('gnox', 'hail.tribute', [
  `"This is the Sudden Inheritance. {amount}, and then you may carry on."`,
  `"{amount}. I've been top of this roost forty years, and whole convoys have paid me that."`,
  `"I've forty guns bearing and a schedule to keep. {amount}, please."`,
  `"I heard your drive two systems off. My hearing will be the last thing to go. It's {amount}."`,
  `"What's that hull, is she new? Send {amount} first and then tell me who built her."`,
  `"{amount} for crossing my part of the sky. I've charged the same since before you could fly."`,
  `"You know why I rob ships? I worked in a bank and I missed the customers. It's {amount}."`,
  `"{amount}, friend. Proceed when it's sent."`,
]);
say('gib', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Gib Tolliver: "Got it. She'll say I should've asked for more, she always does."`,
  `Paid {amount|the toll}. Gib Tolliver: "Thanks. Don't dump the cargo to spite us, it's a waste."`,
  `Paid {amount|the toll}. Gib Tolliver: "That's that. You can light your drive again."`,
]);
say('mags', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Captain Mags: "See, that was easy. Count on us to be here next week as well."`,
  `Paid {amount|the toll}. Captain Mags: "Good. Gib, write it down before you forget."`,
]);
say('nox', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Little Nox: "THANK YOU. I'm standing the guns down now."`,
  `Paid {amount|the toll}. Little Nox: "Received, as ordered. I'm glad that's over."`,
]);
say('sable', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Captain Sable: "That's me three hauls off the pension. Fly safe."`,
  `Paid {amount|the toll}. Captain Sable: "Good. Your cargo's your own, I don't touch it."`,
]);
say('kell', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Captain Kell: "Received. If you meet Dace Orrin out here, I'd pay to hear where."`,
  `Paid {amount|the toll}. Captain Kell: "That's the price I quoted and it's all I'll take."`,
]);
say('dagny', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Old Dagny: "Thank you. ... Lit beacons only, and don't go past the third."`,
]);
say('dunn', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Smiling Dunn: "It's entered in the King's book. I can go below now."`,
  `Paid {amount|the toll}. Smiling Dunn: "Paid in full. No one ever asks for the receipt."`,
]);
say('gnox', 'reply.tribute.pay', [
  `Paid {amount|the toll}. Grandmother Nox: "Proceed. And tell me, did the Lamp Street club win this month?"`,
  `Paid {amount|the toll}. Grandmother Nox: "Good. Now, who fitted those bays? I've not seen that layout."`,
]);
say('gib', 'reply.tribute.fight', [
  `We ran the guns out. The channel stayed open a while, then Gib Tolliver: "Mags. They're arming. This was your idea."`,
  `We ran the guns out. Gib Tolliver: "Fine. I did say we should ask for less."`,
]);
say('mags', 'reply.tribute.fight', [
  `We ran the guns out. Captain Mags: "See, I knew it. Gib, the drive, now."`,
]);
say('nox', 'reply.tribute.fight', [
  `We ran the guns out. Little Nox: "OH NO. Firing, as ordered. Sorry."`,
]);
say('sable', 'reply.tribute.fight', [
  `We ran the guns out. Captain Sable: "That's a pity. Straight in, then, and mind the cargo."`,
]);
say('kell', 'reply.tribute.fight', [
  `We ran the guns out. Captain Kell: "As you like. It'll cost you more than I asked for."`,
]);
say('dunn', 'reply.tribute.fight', [
  `We ran the guns out. Smiling Dunn: "I did tell you about the King's gunners."`,
]);
say('gnox', 'reply.tribute.fight', [
  `We ran the guns out. Grandmother Nox: "Well, that's brave. Main battery, when you're ready."`,
]);
who('call.taunt', { who: { by: 'arch', coward: ['mags'], brawler: ['sable', 'cotter'], ambusher: ['kell'], capital: ['gnox', 'dunn', 'solane', 'bale'], feint: ['gib'], gunner: ['nox', 'kettering', 'wray'],
  duellist: ['corvane'], sniper: ['dagny', 'hespar'], interceptor: ['stroud'], wolf: ['harrow'], fanatic: ['pike'] }, named: 0.3 });
say('mags', 'call.taunt', [`See, we're leaving. Gib, the drive.`, `I've friends coming, a lot of them.`, `That's enough for today. Come about.`, `You've made your point. Gib, get us out.`]);
say('sable', 'call.taunt', [`I'm coming straight in. This boat doesn't turn well.`, `Toll Bridge, closing. Hold fire till we're alongside.`, `It's festival week and I promised the crew, so let's be quick.`, `Right at them. We've no shields worth saving.`]);
say('kell', 'call.taunt', [`Now. All of you, out of the dust.`, `Polite Request, firing. You flew right past us.`, `Guns on. I've waited six hours for a hull like that.`, `Take the escorts first and mind my paint.`]);
say('gnox', 'call.taunt', [`Bring the main battery round. Slowly, they're not going anywhere.`, `Sudden Inheritance, turning to broadside.`, `Screen forward. I want a look at that hull before it's holed.`, `Forty guns, all bearing. Fire.`]);
say('dunn', 'call.taunt', [`King's ships, bring the guns round.`, `You were told what the toll was.`, `Broadside, and take your time over it.`, `I'd have written you a receipt.`]);
say('dagny', 'call.taunt', [`Hold the range. ... They don't pass the beacon.`, `Long guns only. ... Let them come to us.`, `Turn back while you still can.`, `Picket ships, keep your distance and keep firing.`]);
say('gib', 'call.taunt', [`Go easy on us, the reactor's older than I am.`, `We're barely holding together over here.`, `One hit would finish this skiff, and Mags knows it.`, `Don't mind us. We're mostly rust.`]);
say('nox', 'call.taunt', [`FIRING. Sorry about the noise.`, `Four guns, and all of them on you.`, `I'm told to shoot, so I'm shooting.`, `Turrets out. Please just leave.`]);
say('gib', 'call.feign', [`Sorry about that. Mags, drive's lit, go.`, `Playing dead was her idea, and it usually works.`]);
K['call.boss'] = [`{name|The flagship}: "Deal with them."`, `{name|The flagship}: "So they did send someone."`, `{name|The flagship}: "See to that ship."`];
who('call.nemesis', { who: ['nem_creditor', 'nem_kin'], named: 0.6, anyGov: true });
say('nem_creditor', 'call.nemesis', [
  `{name|An old enemy}: "You cost me a drive coil and a gunner's leg. I've got it written down."`,
  `{name|An old enemy}: "I sat cold by this beacon nine days waiting for you. I'm good at waiting."`,
  `{name|An old enemy}: "They laughed at me in the Widow's Share over you. They'll stop after today."`,
  `{name|An old enemy}: "I keep a book of what you've cost me. It runs to a dozen and four entries, and today I close it."`,
]);
say('nem_kin', 'call.nemesis', [
  `{name|An old enemy}: "My pack-sister flew the other skiff. I've brought the rest of the pack."`,
  `{name|An old enemy}: "She was nest-kin. I hatched beside her. I'd sooner be at home, but I owe her this."`,
  `{name|An old enemy}: "No fire, any of you. Knock the drive out and board."`,
  `{name|An old enemy}: "You sank the ship beside mine. I was watching when she went."`,
]);
who('call.hunter', { who: ['venn', 'kray'], crowd: 'any.bounty_hunter', named: 0.5, anyGov: true });
say('venn', 'call.hunter', [
  `Warrant from {govShort|a client}, dated this month. Cut your drive and no one's hurt.`,
  `It's the ninth. {govShort|A client} wants you, pet, and I've come to collect.`,
  `{govShort|Somebody} posted you last week. I'd come quietly, it's less work for us both.`,
  `Hold still for me. I've another one to find after you.`,
]);
say('kray', 'call.hunter', [
  `{govShort|Somebody} wants you and I want a lake house. Nothing against you.`,
  `I've a warrant from {govShort|a client}. I'll take a surrender before I fire.`,
  `I hunt alone, which my people think is a sad thing. {govShort|They} pay on delivery, and it goes home to the pack.`,
  `Don't run. I'm asking you kindly, because once you run I can't seem to stop.`,
]);
who('hail.inspect', { who: { by: 'gov', fed: ['prynne', 'tench', 'rudd', 'stroud', 'kettering'], reb: ['harrow', 'cotter', 'pike'], aur: ['corvane', 'solane', 'hespar'], none: ['wray'] },
  crowd: { by: 'gov', fed: 'fed.customs', reb: 'reb.militia', aur: 'aur.officer', none: 'none.mercenary' }, named: 0.55 });
crowd('fed.customs', 'hail.inspect', {
  _: [
    `"Customs. Cut your drive and have the manifest ready."`,
    `"Stand by for boarding, {ship|vessel}. This takes four minutes if the manifest's right."`,
    `"Scan shows restricted goods in your hold. Hold position."`,
    `"Lane Regulation Nine search. Keep your hatches shut until we're alongside."`,
    `"Meridian Customs. We're matching to your lock now."`,
    `"Your manifest lists machine parts and the scanner lists something else."`,
  ],
  gruff: [`"Drive off, now. I've a full list today and you're on it."`],
  nervous: [`"Customs stop. Please don't run, I'd have to file it."`],
  cheery: [`"Morning. Routine search, and we'll be quick if you are."`],
  weary: [`"Customs. You're my ninth hold today, so let's keep it simple."`],
});
crowd('fed.patrol', 'hail.inspect', {
  _: [
    `"Federation patrol. Cut your drive for a cargo scan."`,
    `"{ship|Vessel}, hold your heading. We've detected contraband."`,
    `"Patrol to the {ship|freighter}: stand by to be searched."`,
    `"You're carrying restricted cargo in Federation space. Heave to."`,
    `"Scan's flagged your hold. A customs boat is on its way."`,
  ],
  gruff: [`"Cut your drive or I cut it for you."`],
  nervous: [`"Hold position, please. I've called it in already."`],
  cheery: [`"Patrol here. A quick look at the hold and you're on your way."`],
  weary: [`"End of a long watch, {ship|Captain}. Heave to and let's get it done."`],
});
crowd('reb.militia', 'hail.inspect', {
  _: [
    `"Militia. Cut your drive, we're having a look in the hold."`,
    `"Something in your hold's set off the scanner. Heave to."`,
    `"We've families downwell of whatever you're carrying, so we're checking it."`,
    `"Colonial militia stop. It's quick if the manifest's honest."`,
    `"Hold up there. We don't let leaf or rifles through without a look."`,
  ],
  gruff: [`"Drive off. I'm not chasing a freighter today."`],
  nervous: [`"Stop, please. I've only the one boat and I don't want to use it."`],
  cheery: [`"Easy there. Open the hold, and if it's clean there's a drink in it for you."`],
  weary: [`"Militia. I've been up since milking, so don't make this long."`],
});
crowd('aur.officer', 'hail.inspect', {
  _: [
    `"You will be searched. It is neither a request nor an honour."`,
    `"The Court's instruments find a relic in your hold. Halt."`,
    `"Outsider, cease your engines and open your hold to my officers."`,
    `"What you carry belongs to the Empire. You will return it now."`,
    `"Halt. A Lector will examine your cargo and then your papers."`,
  ],
  gruff: [`"Halt, or be fired upon. The Court does not ask twice."`],
  nervous: [`"Halt, please. If a relic leaves on my watch it costs me my rank."`],
  cheery: [`"A fine day to be searched, outsider. Do stand by."`],
  weary: [`"Halt. I have searched eleven outsiders this watch and heard eleven excuses."`],
});
crowd('none.mercenary', 'hail.inspect', {
  _: [
    `"Harbour militia. There's a fee on that cargo and we're here to work it out."`,
    `"Cut your drive. The harbourmaster wants a count of what's in your hold."`,
    `"Stop for assessment. We're paid a share of whatever we find."`,
    `"Guild stop. Declared goods pay two percent and undeclared pay more."`,
  ],
  gruff: [`"Heave to. I get paid whether you stop or I stop you."`],
  nervous: [`"Stop, would you? The Guild docks my pay if you get past."`],
  cheery: [`"Afternoon. Let's see what you're worth."`],
  weary: [`"Guild militia. It's a twelve-hour shift, so don't be clever."`],
});
say('prynne', 'hail.inspect', [
  `"Prynne, Customs. Cut your drive, please, and have the manifest ready."`,
  `"Inspector Prynne. I've only just been posted to this lane, so bear with me. Stand by for search."`,
  `"Your scan and your manifest don't agree. I'll need to come aboard and see which is right."`,
  `"Customs stop. It's four minutes if the manifest's in order and a good deal longer if it isn't."`,
  `"Prynne here. Well, the scanner says leaf and your papers say grain. Hold position."`,
  `"Hold your heading, please. I'm sick from the jump, so I'd take it kindly if you didn't run."`,
  `"Stand by for boarding, neighbour. I've a note on a {ship|ship like yours} and I'd like to check it."`,
]);
say('tench', 'hail.inspect', [
  `"Customs. Open the hold and dim your bay lights, I can't see a thing in that glare."`,
  `"Sub-Inspector Tench. The scanner's found something, so I'm coming to find it too."`,
  `"Stand by for search. If it's clean I can still make my card game."`,
  `"Right. Cut your drive. I do the searching and someone else does the fining."`,
  `"Your manifest's too tidy. I've been at this long enough to look twice at a tidy one."`,
]);
say('rudd', 'hail.inspect', [
  `"Customs. Hold still, I'm running the scanner over you now."`,
  `"Ensign Rudd. You're the seventh ship today and the scanner doesn't like you."`,
  `"Cut your drive. There's Dreamleaf showing in your second bay."`,
  `"Stand by. I have to hold the manifest close to read it, so give me a minute."`,
  `"Hold position, stranger. I'm putting Old Margit on you, and Old Margit's the scanner."`,
]);
say('stroud', 'hail.inspect', [
  `"Patrol cutter to the {ship|freighter}, cut your drive for inspection, there's contraband on my scan."`,
  `"I've a restricted-cargo reading off your hold and a customs boat four minutes out, so hold position."`,
  `"Heave to, please, I'd rather not chase you, the fuel they give us is terrible."`,
  `"Stand by for in-spec-tion, and yes, I say it the way the manual spells it."`,
  `"Lieutenant Stroud, Federation patrol. Your hold's flagged and I have to keep you here until Customs arrives."`,
]);
say('kettering', 'hail.inspect', [
  `"Patrol. You've jumped in on top of me with leaf in the hold, so cut your drive."`,
  `"Heave to. I wrote your registry on my hand a minute ago and now I'm reading it back."`,
  `"Lieutenant Kettering. Scan says contraband. Do me a kindness and don't run, I'm a year off my pension."`,
  `"Civilians. You always think the scanner's switched off. Stand by to be searched."`,
]);
say('harrow', 'hail.inspect', [
  `"Militia. Cut your drive, the scanner's showing leaf in your aft hold."`,
  `"Heave to, and throttle that drive right down, it's rattling my teeth."`,
  `"I'm coming over to look at your cargo. I've been up since yesterday, so keep it simple."`,
  `"Colonial militia. Rifles and leaf don't come through here without my say."`,
  `"Hold up. Something in your hold doesn't match your manifest, and I'm the one who checks."`,
]);
say('cotter', 'hail.inspect', [
  `"Militia. We're searching your hold. Where've you come in from, and was there fever there?"`,
  `"Cut your drive. I'll come across when I've finished this mug."`,
  `"The scanner's lit up on your cargo. Open the hatch and stand clear of it."`,
  `"Heave to. They pay me by the search, so I'm thorough."`,
]);
say('pike', 'hail.inspect', [
  `"{ship|Freighter}, cut your drive. I can smell Dreamleaf through two hulls."`,
  `"Militia stop, {ship|freighter}. I'll have that hold open."`,
  `"Heave to. I've turned back three leaf runners this month and you'd make four."`,
  `"{ship|Freighter}, this is Reeve Pike. Stand by, I'm coming alongside now."`,
]);
say('corvane', 'hail.inspect', [
  `"Outsider. Halt. ... There's a relic in your hold and it doesn't leave with you."`,
  `"Prefect Corvane. You'll be searched, and I'll do it myself."`,
  `"Cease your engines. ... I paid a great deal for this post and I don't mean to lose it over your cargo."`,
  `"Halt and open the hold. ... My officers will be gentle with everything that's yours."`,
]);
say('solane', 'hail.inspect', [
  `"You will be searched. I've had no leave in two years, so I'd advise you not to add to my day."`,
  `"Under-Archon Solane. Cease your engines and open the hold."`,
  `"The instruments show a relic aboard. It will be returned, and then you may go."`,
  `"Halt. I'm bringing the ship round, which takes a while, and you'll wait while I do."`,
]);
say('hespar', 'hail.inspect', [
  `"The Court requires. Well. The Court requires that you halt and be searched."`,
  `"Halt, please. I've no wish to fire on a merchant and my crew have less."`,
  `"There is a relic in your hold. I would hand it over, in your place, and I mean that."`,
  `"Legate Hespar, border squadron. Cease your engines and my people will be quick."`,
]);
say('wray', 'hail.inspect', [
  `"Harbour militia! Cut your drive and open the hold."`,
  `"I've searched forty ships today and found something in every one. Heave to."`,
  `"Guild stop. Whatever's undeclared in there, I get a share for finding it."`,
  `"Hold position. I'll be across as soon as I've signed for the last one."`,
]);
who('hail.fine', { who: { by: 'gov', fed: ['bale', 'kettering', 'tench', 'stroud'], reb: ['harrow', 'pike', 'cotter'], aur: ['hespar', 'solane', 'corvane'], none: ['wray'] },
  crowd: { by: 'gov', fed: 'fed.patrol', reb: 'reb.militia', aur: 'aur.officer', none: 'none.mercenary' }, named: 0.55 });
crowd('fed.patrol', 'hail.fine', {
  _: [
    `"Federation patrol. Your registry shows {amount} unpaid."`,
    `"{amount} in fines, {ship|Captain}. Transfer it and the flag comes down a grade."`,
    `"You're wanted for non-payment. {amount} settles it here."`,
    `"This is a collection stop. {amount}, or I escort you to the nearest office."`,
    `"Records show three notices sent and none answered. That's {amount} now."`,
  ],
  gruff: [`"Pay the {amount} or I board and take it in cargo."`],
  nervous: [`"It's {amount}. Please pay, I don't want to have to call the cutter in."`],
  cheery: [`"Good news, it's only {amount}. Pay now and you're clear by the next beacon."`],
  weary: [`"{amount}. I've chased your registry across two systems, so let's finish it."`],
});
crowd('reb.militia', 'hail.fine', {
  _: [
    `"There's {amount} owing on your ship. Pay it and we wave you through."`,
    `"The assembly fined you {amount}. I'm only the one who collects."`,
    `"You owe {amount} out here, and folk out here pay what they owe."`,
    `"{amount}, and then you're welcome at our pads again."`,
  ],
  gruff: [`"{amount}. Pay or turn round."`],
  nervous: [`"I've been told to collect {amount}. I'd be glad if you just paid it."`],
  cheery: [`"It's {amount}, friend. Settle up and I'll stand you a drink at the pad."`],
  weary: [`"{amount}. It's been on the books since harvest."`],
});
crowd('aur.officer', 'hail.fine', {
  _: [
    `"The Court has recorded your offence. {amount} and it is forgotten."`,
    `"You owe the Empire {amount}. One does not stay in debt to the Empire."`,
    `"{amount}, outsider, and you may use these lanes again."`,
    `"A fine of {amount} is entered against you. Remit it now."`,
  ],
  gruff: [`"{amount}. Pay, or be escorted out of the Empire."`],
  nervous: [`"{amount}, please. My superiors are watching this lane."`],
  cheery: [`"Only {amount}. The Court is in a generous mood this week."`],
  weary: [`"{amount}. I have collected from outsiders all this reign and the list never gets shorter."`],
});
crowd('none.mercenary', 'hail.fine', {
  _: [
    `"Guild collections. You owe {amount}."`,
    `"There's {amount} against your name at the harbour office. Pay me and it's cleared."`,
    `"The board's posted you for {amount}. I take ten percent for bringing it in."`,
    `"{amount}, and the ports stop turning you away."`,
  ],
  gruff: [`"{amount}. I collect it in credits or in cargo, and I don't mind which."`],
  cheery: [`"It's {amount}. Cheaper than last month, the board's cut the interest."`],
  weary: [`"{amount}. You're the last name on today's sheet."`],
});
say('bale', 'hail.fine', [
  `"{ship|Captain}, you've three unpaid notices. That's {amount}, and I'd like it now."`,
  `"Commander Bale, Federation patrol. Your fines stand at {amount}."`,
  `"It's {amount}. Dead simple, mate: you pay and I don't board."`,
  `"Follow my blue lights in and transfer {amount}. Then we're done with each other."`,
  `"Pay the {amount} and I can get back to the galley. I've bread proving."`,
]);
say('kettering', 'hail.fine', [
  `"Your fine's {amount}. I had it written on my hand and I've only now found it."`,
  `"Patrol. There's {amount} against your registry, and I'd sooner collect it than chase you."`,
  `"It's {amount}. Pay up, there's a good captain, I've a clean year to finish."`,
  `"{amount} outstanding. I don't make the figures, I only read them out."`,
]);
say('tench', 'hail.fine', [
  `"Customs. The fine's {amount}, and before you ask, the amount's not mine to change."`,
  `"You owe {amount}. I find things, I don't set fines, so there's no point arguing with me."`,
  `"{amount} on your registry since last quarter. Pay it and I'll close the file tonight."`,
]);
say('stroud', 'hail.fine', [
  `"You've {amount} in fines on your registry and I'm required to collect it before you go on."`,
  `"Lieutenant Stroud. It's {amount}, and I know what owing money is like, so I'll be civil about it."`,
  `"Pay the {amount} now and I'll log you as co-op-er-a-tive."`,
]);
say('harrow', 'hail.fine', [
  `"You owe the Colonies {amount}. Pay me and I'll clear it before I go off watch."`,
  `"Militia. There's {amount} against your ship, and you don't land owing it, not on my watch."`,
  `"It's {amount}. I'm too tired to argue the figure with you."`,
]);
say('cotter', 'hail.fine', [
  `"{amount} owing. They pay me to collect it, so I'm collecting it."`,
  `"The fine's {amount}. Transfer it and I'll get back to my mug."`,
  `"You owe {amount}. I've no feelings about it either way."`,
]);
say('pike', 'hail.fine', [
  `"{ship|Freighter}, you owe {amount}. Pay it and there's no harm done."`,
  `"There's {amount} on your ship's name. I'd settle it before the assembly meets again."`,
  `"{amount}, {ship|freighter}, and then I'm off watch and you're on your way."`,
]);
say('hespar', 'hail.fine', [
  `"The Court requires. Well. The Court requires {amount}, and I'd pay it."`,
  `"You owe {amount}. I say it without pleasure, I've been fined by the Court myself."`,
  `"{amount}, and my crew will see you to the border unharmed."`,
]);
say('solane', 'hail.fine', [
  `"{amount} is owed. Remit it and I shan't have to turn this ship round."`,
  `"You are in arrears by {amount}. I have no patience left this year, so pay."`,
  `"The penalty is {amount}. It is the same for everyone and it is not discussed."`,
]);
say('corvane', 'hail.fine', [
  `"You owe the Court {amount}. ... Pay it, I've bribes of my own to cover."`,
  `"{amount}, outsider. ... I'd not argue with the Court, I never win."`,
  `"A fine of {amount}. ... Send it and I'll forget your registry."`,
]);
say('wray', 'hail.fine', [
  `"You owe the Guild {amount}! Pay me and I'll stamp it cleared."`,
  `"Collections. {amount}, and ten percent of that's mine, so I'm keen."`,
  `"{amount} on the harbour board against your name. Transfer it now."`,
]);
say('prynne', 'reply.inspect.submit', [
  `Searched. Inspector Prynne: "I'm sorry, it has to go in the report. One moment, my lace has come undone again."`,
  `Searched. Inspector Prynne: "That's the lot. You've been decent about it and I'll say so on the form."`,
]);
say('rudd', 'reply.inspect.submit', [`Searched. Ensign Rudd: "That's seven cleared today. The record on this desk is nine."`]);
say('tench', 'reply.inspect.submit', [`Searched. Sub-Inspector Tench: "Found it. Rudd will write up the fine and I'm going to my card game."`]);
say('wray', 'reply.inspect.bribe.ok', [`Paid {amount}. Sergeant Wray: "That's a month off my brother's debt. Go on, get out of here."`]);
say('tench', 'reply.inspect.bribe.ok', [`Paid {amount}. Sub-Inspector Tench: "Machine parts, then. I'm due at a card table anyway."`]);
say('corvane', 'reply.inspect.bribe.ok', [`Paid {amount}. Prefect Corvane: "That covers one of mine. ... Go, and take the thing with you."`]);
say('prynne', 'reply.inspect.bribe.fail', [`Inspector Prynne: "No, thank you. I'll note the offer, and I'm afraid the {amount} stays with me as evidence."`]);
say('kettering', 'reply.inspect.bribe.fail', [`Lieutenant Kettering: "I can't, friend. I'm one clean year off my pension and this would finish it." He kept the {amount}.`]);
say('harrow', 'reply.inspect.bribe.fail', [`Militia Captain Harrow: "You've picked the wrong woman on the wrong day." The {amount} went in as evidence.`]);
say('stroud', 'reply.inspect.run', [`We ran. Lieutenant Stroud: "Evading, logged, and I'm coming after you, so you've saved yourself nothing."`]);
who('combat.assist', { who: { by: 'gov', fed: ['bale', 'stroud', 'kettering'], reb: ['harrow', 'pike', 'cotter'], aur: ['hespar', 'solane'], none: ['wray'] }, named: 0.45 });
say('bale', 'combat.assist', [`"Patrol's with you. Stay on my blue lights."`, `"Commander Bale. Hold your heading, I'm bringing the squadron across."`, `"Keep flying straight. We'll do the shooting."`]);
say('stroud', 'combat.assist', [`"Look alive, {ship|freighter}, raiders on your stern, I'm coming in."`, `"Cutter inbound, hold your heading, I've got the one behind you."`, `"I'm on them. Don't turn, you'll cross my guns."`]);
say('kettering', 'combat.assist', [`"Hang on, friend. I'm slower than I was but I'm coming."`, `"Patrol here. Bless you, you picked a bad lane. Engaging."`, `"There's more backup behind me. It's Stroud, and she can shoot."`]);
say('harrow', 'combat.assist', [`"Militia's here. Form on me and keep that drive down."`, `"Not on my watch. All boats, on the raiders."`, `"We've got them. Take your cargo and go."`]);
say('pike', 'combat.assist', [`"{ship|Freighter}, I'm going in ahead of you. Don't argue."`, `"Stay behind me, {ship|freighter}. I've done this more than you have."`, `"Reeve Pike, coming in close."`]);
say('cotter', 'combat.assist', [`"Militia. I'll take the near one."`, `"Hold on. I'm putting the mug down."`, `"We're paid to keep this lane, so we're keeping it."`]);
say('hespar', 'combat.assist', [`"My crew is. My crew's coming to help you."`, `"Hold on. This is my squadron's doing and not the Court's."`, `"Legate Hespar. Get behind us."`]);
say('solane', 'combat.assist', [`"I am turning to cover you. It takes a moment."`, `"Stand clear of my broadside, good captain."`, `"Under-Archon Solane. The lane is the Court's and so is this fight."`]);
say('wray', 'combat.assist', [`"Harbour militia, coming in hot!"`, `"I've sunk twenty of these this year. Watch."`, `"Guild's paying for this one. Get clear."`]);
// A border raid in front of us: the home patrol asks whose side we are on.
K['hail.side'] = { by: 'gov',
  fed: [
    `"{foeAdj|Enemy} raiders in {system|this system}. Stand with the patrol and we pay {amount|a bounty} a raider."`,
    `"Federation patrol to all armed ships: {foeAdj|hostile} raid in progress. {amount} for each one you stop, and it goes on your record."`,
    `"We're short a cutter and there's a {foeAdj|foreign} raid coming in. Fight with us for {amount} a kill."`,
  ],
  reb: [
    `"{foeAdj|Enemy} raiders over the farms. Stand with us and it's {amount|a bounty} a raider, and we'll remember it."`,
    `"We've a {foeAdj|foreign} raid in {system|the system} and not enough boats. {amount} for every one you put down."`,
    `"Militia calling any armed ship. {foeAdj|Hostile} raiders, {amount} a head, and a welcome at every pad after."`,
  ],
  aur: [
    `"{foeAdj|Foreign} ships have entered {system|this system} uninvited. The Court will pay {amount|a bounty} for each you remove."`,
    `"Outsider, you may be of use. {amount} for each {foeAdj|enemy} raider, and the Court will remember your face."`,
    `"A {foeAdj|foreign} raid. Assist the squadron and receive {amount} a ship."`,
  ],
  none: [
    `"{foeAdj|Hostile} raiders in {system|the harbour}. The Guild's paying {amount|a bounty} a ship to anyone who'll fight."`,
    `"Harbour militia. We've a {foeAdj|foreign} raid and a budget: {amount} per raider."`,
    `"{amount} a kill, Guild rates, if you'll help us clear these {foeAdj|foreign} ships."`,
  ],
  _: [
    `"Raiders in {system|this system}. Stand with us for {amount} a raider."`,
    `"There's a raid coming in and we need guns. {amount} for each one you stop."`,
    `"Raiders on the lane. Fight with the patrol and it's remembered."`,
  ],
};
who('hail.side', { who: { by: 'gov', fed: ['bale', 'stroud'], reb: ['harrow', 'pike'], aur: ['hespar', 'solane'], none: ['wray'] }, named: 0.5 });
say('bale', 'hail.side', [
  `"Commander Bale. {foeAdj|Enemy} raiders in {system|this system} and I'm two ships short. {amount} a raider if you'll fly with us."`,
  `"There's a {foeAdj|foreign} raid coming down the lane. Form on my blue lights and it's {amount} for each one you stop."`,
]);
say('stroud', 'hail.side', [
  `"{foeAdj|Foreign} raiders, six of them, and there's only my cutter, so I'm asking: {amount} a kill if you'll help."`,
  `"We've a raid in {system|this system} and I can pay {amount} for every {foeAdj|enemy} ship you put down."`,
]);
say('harrow', 'hail.side', [
  `"{foeAdj|Foreign} raiders over the farms and I've three boats. Fight with us and it's {amount} a raider."`,
  `"Militia. There's a raid on and I need every gun in {system|the system}. {amount} each, and our thanks besides."`,
]);
say('pike', 'hail.side', [`"{foeAdj|Enemy} raid, {system|right here}. Come in behind me and it's {amount} for each one, paid by the assembly."`]);
say('hespar', 'hail.side', [`"There are {foeAdj|foreign} ships in my lane. My crew would welcome help, and I can pay {amount} for each raider."`]);
say('solane', 'hail.side', [`"A {foeAdj|foreign} raid, and I have one ship that turns slowly. Assist, and it is {amount} for each you destroy."`]);
say('wray', 'hail.side', [`"{foeAdj|Foreign} raid on the harbour! The Guild pays {amount} a ship, and I'll sign for every one you get."`]);
// A government that honours us offers a favour, for a little of that honour.
K['hail.favour'] = { by: 'gov',
  fed: [
    `"Your name's good with the sector office. There's an old prize claim they'd settle in your favour for {amount|a fair sum}, if you ask."`,
    `"The Federation owes you a favour or two. Say the word and a pending claim pays out {amount}."`,
    `"You're on the commended list. I can have {amount} in back prize money released, though it uses up some goodwill."`,
  ],
  reb: [
    `"The assembly thinks well of you. There's {amount} in the relief fund they'd vote your way if you asked."`,
    `"You've friends out here. Ask, and the co-op will settle that old salvage claim for {amount}."`,
    `"Folk remember what you did. There's {amount|money} going if you want to call it in."`,
  ],
  aur: [
    `"The Court holds you in some regard. A petition in your name would yield {amount}, at a cost to that regard."`,
    `"You are known favourably. {amount|A sum} may be had from the treasury by asking, and the asking is noted."`,
    `"The Court can be generous to those it remembers. {amount}, should you wish to spend the remembering."`,
  ],
  _: [
    `"Your name opens doors here. There's {amount} to be had if you care to lean on it."`,
    `"You're well thought of in this sector. Ask, and an old claim pays you {amount}."`,
    `"There's a favour owing to you here, if you want to call it in."`,
  ],
};
who('hail.favour', { who: { by: 'gov', fed: ['kettering', 'bale'], reb: ['pike', 'harrow'], aur: ['hespar'] }, named: 0.5 });
say('kettering', 'hail.favour', [`"You're on the commended list, friend. I can have {amount} in old prize money released if you want it, though it uses up goodwill."`]);
say('bale', 'hail.favour', [`"The sector office owes you. Say so and I'll put through a claim for {amount}."`]);
say('pike', 'hail.favour', [`"The assembly's got {amount} set by for a ship that's done right by us. Ask and it's yours."`]);
say('harrow', 'hail.favour', [`"You've earned a favour out here. There's {amount} in the militia fund, if you'd sooner have that than our thanks."`]);
say('hespar', 'hail.favour', [`"You are well regarded. I can. I could ask the treasury for {amount} on your behalf, if you wish it spent."`]);
who('hail.fuel', { who: { by: 'gov', reb: ['thatcher', 'loam', 'yarrow'], none: ['kit', 'thatcher', 'crane'], _: ['thatcher', 'kit'] },
  crowd: { by: 'gov', reb: 'reb.trader', none: 'none.trader', _: 'any.merchant' }, named: 0.5 });
crowd('any.merchant', 'hail.fuel', {
  _: [
    `"Hauler here, tanks empty. A jump's worth of fuel and I'll pay what I can."`,
    `"We've been drifting three days in {system|this system}. Any fuel you can spare."`,
    `"The fuel we bought at the last port was watered. Can you spare a jump of the real thing?"`,
    `"My navigator swore there was a station here and there isn't. Have you fuel for one jump?"`,
    `"The owner's going to dock my pay for this. Could you sell me a jump's worth of fuel?"`,
    `"We're dry. You're the first ship through in a day, so I'm asking."`,
  ],
  gruff: [`"Out of fuel. I'll pay for a jump's worth and I won't haggle."`],
  nervous: [`"Please, we've air for two more days and no fuel at all. One jump's worth?"`],
  cheery: [`"Morning! We've run the tanks dry like fools. Could you spare a jump?"`],
  weary: [`"Third time this year I've run dry. A jump's worth, if you would."`],
});
crowd('reb.trader', 'hail.fuel', {
  _: [
    `"Farm hauler, out of fuel. I've seed aboard that needs to be in the ground this month."`,
    `"We're dry in {system|this system}. A jump's worth and the co-op will pay you back."`,
    `"Ran the tanks down getting here ahead of the frost. Can you spare a jump?"`,
    `"Tanks are empty and I've forty sacks of grain to deliver. Help a hauler out."`,
  ],
  gruff: [`"I'm dry. Don't make me ask twice, it's hard enough once."`],
  cheery: [`"Hello there! I don't suppose you've a jump of fuel going spare?"`],
  weary: [`"Been coasting since yesterday. One jump's worth and I can get the crop home."`],
});
crowd('none.trader', 'hail.fuel', {
  _: [
    `"Out of fuel on a timed contract. I'll pay over the pad rate for one jump's worth."`,
    `"I cut the fuel margin to carry more freight, and I cut it too fine. Can you sell me a jump?"`,
    `"Dry tanks. Name a price for one jump of fuel, within reason."`,
    `"I'm losing two percent a day sitting here. A jump's worth, at your price."`,
  ],
  gruff: [`"Fuel. One jump. I'll pay, so let's not make a speech of it."`],
  nervous: [`"My delivery's due tomorrow and I'm adrift. Please, one jump's worth."`],
  cheery: [`"Embarrassing, this. I've a full hold and empty tanks. Sell me a jump?"`],
});
say('thatcher', 'hail.fuel', [
  `"I've fuel for half a jump. Could you spare the other half?"`,
  `"The Borrowed Mule's dry again. One jump's worth would see me to a pad."`,
  `"I'm out of fuel in {system|this system}, and the cabin's gone cold, which is bad for me and worse for my temper. The dog's fine."`,
  `"Say that again? My hearing's poor on this side. I'm asking for a jump of fuel."`,
  `"Ahem. Strictly speaking I've run dry through my own sums. Could you spare a jump, pal?"`,
  `"I bought fuel on {planet|the last world} and half of it was water. A jump's worth, if you can."`,
]);
say('loam', 'hail.fuel', [
  `"I've run the tanks dry again. A jump's worth, if you can spare it."`,
  `"Rain At Last, out of fuel. I was singing at the helm and missed the gauge."`,
  `"Three days adrift with a hold of beans. Could you let me have fuel for one jump?"`,
  `"I'm dry, master. I'll pay you in credits or beans, whichever you'd sooner have."`,
  `"I can't bear to be pitied, so I'll ask it plainly: one jump of fuel."`,
]);
say('kit', 'hail.fuel', [
  `"Net Thirty, Kit Sorrel. I skipped the fuel stop to beat Crane to {planet|port} and I've run dry."`,
  `"It's Kit Sorrel. I'm out of fuel. I'll pay double once this {cargo|cargo}'s sold."`,
  `"I'm dry, and I've shut the heater off to save power, so I'm slowing down. One jump's worth and I'll owe you, on paper."`,
  `"Can anyone hear me? Net Thirty, no fuel. Please don't tell anyone called Sorrel."`,
  `"I trimmed the fuel to fit four more crates. One jump, Cap, and I'll never do it again."`,
]);
say('yarrow', 'hail.fuel', [
  `"Late Frost, out of fuel. I've seed for forty farms aboard and a week to land it."`,
  `"I'm dry. I outran two corsairs to get here and it took everything in the tanks."`,
  `"Could you spare a jump's worth? I'll pay at the pad rate and thank you for it."`,
]);
say('crane', 'hail.fuel', [
  `"Crane, of the Fair Market. I'm short one jump of fuel and I'll pay above the rate for it."`,
  `"I'll say this once: I misjudged the fuel. One jump's worth, at your price."`,
  `"My father's aboard and I'd like him at a port tonight. Could you sell me a jump of fuel?"`,
]);
say('thatcher', 'reply.fuel.give', [`Gave fuel. Gus Thatcher: "I'll pay you at Ma Hobbs's, after I've paid her, and I mean it." He sent {amount|what he had}.`]);
say('loam', 'reply.fuel.give', [`Gave fuel. Old Eben Loam: "Bless you. Come by the Rain At Last for beans any time." He sent {amount|a few credits}.`]);
say('kit', 'reply.fuel.give', [`Gave fuel. Kit Sorrel: "You've saved the whole run. I'm writing it down as a debt, with your ship's name." She sent {amount|what she could}.`]);
say('crane', 'reply.fuel.give', [`Gave fuel. Factor Crane: "Thank you. You'll find I've paid over the rate." He sent {amount|a fair sum}.`]);
say('kit', 'reply.fuel.refuse', [`We flew on. Kit Sorrel: "Fine. I'll remember the ship." The channel stayed open until we were out of range.`]);
say('thatcher', 'reply.fuel.refuse', [`We flew on. Gus Thatcher: "Fair enough. Someone'll be along."`]);
who('hail.rumour', { who: ['pax'], crowd: 'any.merchant', named: 0.4 });
say('pax', 'hail.rumour', [
  `"Courier. News is free. There's a lead as well, and that's {amount}."`,
  `"I've come from {system|up the lane} with mail and one thing worth paying for. It's {amount}."`,
  `"I picked something bright off a wreck no one's claimed, and I know the system. {amount} for the name."`,
  `"Nine days in this cockpit and I can't spread a wing in it. Buy the lead or don't, I need to dock."`,
  `"The lead's {amount}, customer. It goes to my sister's school fees, so I don't discount."`,
  `"Fair enough if you only want the news. The location's {amount} if you change your mind."`,
]);
crowd('any.merchant', 'hail.rumour', [
  `"Mail boat. I saw something on the way in that you could use. {amount} for where."`,
  `"Courier. Slow day, so I'm selling what I know for {amount}."`,
  `"I've a lead and no hold to use it with. It's yours for {amount}."`,
  `"Courier, out of {system|the next system}. Free news, and a paid tip if you want one."`,
]);
who('combat.mayday', { who: ['penhale', 'yarrow', 'kit', 'crane', 'loam'], crowd: 'any.merchant', named: 0.4, anyGov: true });
crowd('any.merchant', 'combat.mayday', [
  `"Mayday! {name|Hauler} under fire in {system|this system}. We've no guns to speak of."`,
  `"We're hit and the drive's failing. Anyone with guns, please."`,
  `"They've holed the hold. I've six crew aboard. Mayday."`,
  `"Raiders, two of them. I'll pay salvage rates to anyone who drives them off."`,
  `"Mayday, mayday. We can't outrun them and we can't fight them."`,
]);
say('penhale', 'combat.mayday', [
  `"MAYDAY. Liner Meridian Dawn, forty passengers and one gun. Raiders on us. Any armed ship, please."`,
  `"This is the liner Meridian Dawn. By lane law any armed vessel in range is obliged to assist, and I'm asking you to."`,
  `"MAYDAY. I can't say this quietly, so my passengers have all heard. We need help now."`,
  `"Liner under attack in {system|this system}. I have children aboard and the raiders know it."`,
]);
say('yarrow', 'combat.mayday', [
  `"Mayday! Late Frost, seed grain for forty farms, two raiders on me! Anybody!"`,
  `"Late Frost, under attack! I've outrun worse than these but the drive's hit!"`,
  `"Mayday! They're after the seed, and it's no use to them, they'll only dump it!"`,
]);
say('kit', 'combat.mayday', [
  `"Mayday! Kit Sorrel, Net Thirty! Two on my stern! Where's the patrol?"`,
  `"Mayday! Any other Mesket would dump the cargo and run, and I can't, it's the whole loan! Somebody help me!"`,
  `"Is anyone there? They're on my stern and no one's answering. Please say something."`,
  `"Net Thirty, under attack in {system|this system}! I'm turning to fight, and I'd like company!"`,
]);
say('crane', 'combat.mayday', [
  `"Crane here, Fair Market. Raiders. I've my father aboard, he's eighty-one. Name your price."`,
  `"Mayday. House Crane will pay whatever you ask for an escort out of {system|this system}."`,
  `"Fair Market, under attack. Help me and you'll not regret the fee."`,
]);
say('loam', 'combat.mayday', [
  `"Mayday. Rain At Last. They want my beans, of all things, and they've shot the drive to get them."`,
  `"I'm an old man with a hold of beans. Would somebody please shoot these people."`,
]);
// A distress call from another system, relayed. Only the player answers these.
K['hail.rescue'] = [
  `"Mayday, any ship: {name|a merchant}, under attack in {system|a nearby system}." They're offering {amount|a reward}.`,
  `A distress call from {system|a nearby system}: {name|a merchant} has raiders on her. The reward is {amount|not stated}.`,
  `"{name|Merchant ship} to anyone listening. Raiders in {system|this system}. We'll pay {amount|well} for help."`,
  `Mayday relayed from {system|a nearby system}. {name|A merchant} is under fire and asking for any armed ship.`,
];
who('call.thanks', { who: ['yarrow', 'penhale', 'kit', 'crane', 'loam', 'thatcher'], named: 0.4, anyGov: true });
say('yarrow', 'call.thanks', [`You came! Every sack's still whole. Thank you!`, `I'll tell all forty farms who it was.`, `Thank you, Captain. I couldn't have outrun those two.`]);
say('penhale', 'call.thanks', [`Forty passengers thank you, and so do I.`, `I'm sending over a jar of pickled eggs. Don't laugh, they're good.`, `It'll go in my log with your ship's name.`]);
say('kit', 'call.thanks', [`You came! I'd have lost the ship. Thank you!`, `I'm writing to my sisters about this. I'll leave out the pirates.`, `I owe you, Cap, and I pay what I owe.`]);
say('crane', 'call.thanks', [`House Crane is in your debt, and we settle our debts.`, `Thank you. My father slept through it.`, `Send your fee to the Fair Market. I'll not argue the figure.`]);
say('loam', 'call.thanks', [`Bless you. The beans and I are both grateful.`, `Thank you, master. I'll sing you one at Ma Hobbs's.`]);
say('thatcher', 'call.thanks', [`Thanks, pal. I'd dumped the cargo already. The dog's stopped shaking.`, `I'll stand you a meal at Ma Hobbs's for that.`]);
who('call.friend', { who: ['yarrow', 'penhale', 'kit', 'crane', 'loam'], named: 0.5, anyGov: true });
say('kit', 'call.friend', [`{name|An old acquaintance}: "Cap! It's Kit! I made the loan payment. Here, this is for the day you pulled me out."`]);
say('yarrow', 'call.friend', [`{name|An old acquaintance}: "Captain! The seed came up, all of it. The farms sent this for you."`]);
say('penhale', 'call.friend', [`{name|An old acquaintance}: "Pilot! The company voted you this. I told them to make it more."`]);
say('crane', 'call.friend', [`{name|An old acquaintance}: "Cousin. House Crane pays its debts, and this one's yours."`]);
say('loam', 'call.friend', [`{name|An old acquaintance}: "Master! I've news for you, and a sack of beans if you'll take it."`]);
who('escort.ack', { who: ['marsh', 'verrin', 'kaz'], named: 0.5, seedBy: 'name', anyGov: true });
say('marsh', 'escort.ack', { by: 'order',
  formation: [`"Moving up, Number. I'd only just got comfortable."`, `"Forming up. Slowly."`],
  defend: [`"I'll sit on your beam. It suits me."`, `"Covering you. Wake me if they get close."`],
  attack: [`"Close work. That I'll do."`, `"Going in. Don't expect it fast."`],
  hold: [`"Holding. I've the heat lamp on, so gladly."`, `"I'll wait here, then."`],
  _: [`"Heard you."`, `"Aye. In a minute."`],
});
say('verrin', 'escort.ack', { by: 'order',
  formation: [`"Formation. Four hundred off your quarter and no closer."`, `"In station."`],
  defend: [`"Defending at range. I don't close, you follow?"`, `"I'll cover you from here."`],
  attack: [`"Attack. Range nine hundred, firing."`, `"Engaging from distance."`],
  hold: [`"Holding. It costs you the same."`, `"Standing off."`],
  _: [`"Understood."`, `"Order logged."`],
});
say('kaz', 'escort.ack', { by: 'order',
  formation: [`"On your wing, Cap, close as you like."`, `"Forming up. Watch this turn."`],
  defend: [`"I'll run rings round you. Nothing gets through."`, `"Covering. I'm faster than anything out here."`],
  attack: [`"Going in first!"`, `"On it. They'll not see me till I'm past."`],
  hold: [`"Holding. Do I have to?"`, `"Standing off. Shout the second you want me."`],
  _: [`"Got it!"`, `"Aye, Cap."`],
});
who('call.escortkill', { who: ['marsh', 'verrin', 'kaz'], named: 0.5, seedBy: 'name', anyGov: true });
say('marsh', 'call.escortkill', [`{name|Escort}: he's done. I'm going back to my chair.`, `{name|Escort}: got him. He said "Oh no, my reactor," in about that voice.`, `{name|Escort}: one down, and I never left your beam.`]);
say('verrin', 'call.escortkill', [`{name|Escort}: one down. She's sixty years old and she still did that.`, `{name|Escort}: target destroyed at range.`, `{name|Escort}: kill confirmed. That's my day's pay covered.`]);
say('kaz', 'call.escortkill', [`{name|Escort}: got him on the second pass!`, `{name|Escort}: splash one. Did you see that, Cap?`, `{name|Escort}: got him. I've known that hull two years, and he owed me.`]);
who('escort.damage', { who: ['marsh', 'verrin', 'kaz'], named: 0.5, seedBy: 'name', anyGov: true });
say('marsh', 'escort.damage', [`"I'm holed, Number. Still here, since moving's too much trouble."`, `"That's my shields. I'll need cover if you want me kept."`, `"Heat's gone on my bridge and I'm slowing down. Cover me, Number."`]);
say('verrin', 'escort.damage', [`"Hit. Forty percent, less twelve. Cover me or I withdraw."`, `"Shields gone. I said I don't close, and now I'm opening the range."`, `"Hull damage. If she takes another I leave, as agreed."`]);
say('kaz', 'escort.damage', [`"Breach aft, Cap. I'm yawning, and that means it's bad."`, `"Shields gone. Get one of them off me, would you?"`, `"I'm hit. Still fast, only not as fast."`]);
who('bar.hire', { who: ['marsh', 'verrin', 'kaz'], crowd: 'any.escort_captain', named: 0.45, seedBy: 'name', anyGov: true });
crowd('none.mercenary', 'bar.hire', {
  _: [
    `"Guild-licensed escort. {amount} a day, a week in advance."`,
    `"{amount} a day. I take ten percent of any bounty I finish."`,
    `"I'm between contracts. {amount} a day gets you a {hull|ship} and six gunners."`,
    `"{amount} a day, and I stay as long as it's paid."`,
  ],
  gruff: [`"{amount} a day. I don't do speeches and I don't do discounts."`],
  nervous: [`"{amount} a day? I can go lower. I need the work."`],
  cheery: [`"You'll like us. {amount} a day and we're good company in port."`],
  weary: [`"{amount} a day. I've a refit to pay off, so I'll not walk out on you."`],
});
say('marsh', 'bar.hire', [
  `"{amount} a day. I'll do the close work, and I won't do it fast."`,
  `"Dory Marsh. Ten years militia. {amount} a day and I stay on your beam."`,
  `"I'm cheap at {amount} a day because I don't chase. Give me a station and I'll hold it like a warm rock."`,
]);
say('verrin', 'bar.hire', [
  `"{amount} a day, paid mornings. I hold the range and I don't close."`,
  `"Verrin. The boat's sixty years old and I trust her over anything newer. {amount} a day."`,
  `"If she's hit hard, I leave. I tell every captain that before they pay me {amount}."`,
]);
say('kaz', 'bar.hire', [
  `"{amount} a day and I'm the fastest thing you'll hire on this pad."`,
  `"Kaz Rook. I fly the passes no one else will. {amount} a day."`,
  `"Take me on at {amount} a day. I never forget a face, and I know which captains out here have fired on mine."`,
]);
// A ship we cannot take yet is in the system.
K['log.danger'] = [
  `{name|A dangerous ship} is in {system|this system}, in a {hull|ship} that outguns us.`,
  `Warning: {name|a hostile captain} in a {hull|warship}, here in {system|this system}. We can't take her yet.`,
  `{name|A heavy ship} is on the scanner. A {hull|hull like that} is more than a match for us.`,
  `Keep clear of {name|that ship}. She's a {hull|warship} and we aren't ready for her.`,
];
// Beaten, and let go: defeat is not always death.
K['log.beaten'] = [
  `Beaten. We struck to {name|them}, and they took {amount|a purse} and left us the ship.`,
  `We lost that one. {name|They} took {n|some} tons of cargo and {amount|money} and let us go.`,
  `The {ship|ship} struck her colours to {name|the victor}. We keep the hull and little else.`,
  `Struck to {name|them}. {amount|The purse} went across and the drive is limping.`,
  `We were beaten and gave up the cargo, but everyone aboard is alive.`,
];
// ------------------------------------------------------------------------------------- the saga
// The things nobody scripted, one sentence each, with the other party named.
K['saga.beaten'] = [
  `Beaten in {sys|this system} by {name|a better ship}. They took {amount|a purse} and left us the hull.`,
  `We struck to {name|them} in {sys|this system} and lost {n|some} tons of cargo and {amount|a purse}.`,
  `{name|A better ship} had us in {sys|this system}. We paid {amount|what we had} and were let go.`,
];
K['saga.comeback'] = [
  `We had lost the fight in {sys|this system}, and turned it round.`,
  `Down to the last of the hull in {sys|this system}, and we still won it.`,
  `It was going against us in {sys|this system} until the shields came back.`,
];
who('bar.tender', { who: { by: 'gov', fed: ['pell'], reb: ['hobbs'], aur: ['ilvane'], pir: ['cass'], none: ['dunmore'] }, named: 1 });
say('pell', 'bar.tender', K['bar.tender'].fed);
say('hobbs', 'bar.tender', K['bar.tender'].reb);
say('ilvane', 'bar.tender', K['bar.tender'].aur);
say('cass', 'bar.tender', K['bar.tender'].pir);
say('dunmore', 'bar.tender', K['bar.tender'].none);
// A second haven barkeep, for callers that ask for him by id (who: 'pa_tolliver').
say('pa_tolliver', 'bar.tender', [
  `Pa Tolliver: "Name's Tolliver. My boy started the 'Pa' and now the whole haven does it. What'll it be?"`,
  `Pa Tolliver: "My son's on a skiff under that Mags woman. If you meet him, tell him his room's still here."`,
  `Pa Tolliver: "Shut that door, sunshine. I've two coats on and I'm still cold."`,
  `Pa Tolliver: "The crews pay their tabs after a good week, and this hasn't been one."`,
  `Pa Tolliver: "I've a chess move two months overdue to a man called Cotter. I can't see a way out of it."`,
  `Pa Tolliver: "I played a customs man on a stage once. 'Stand by for inspection.' They liked that here."`,
]);
who('rumour.price', { who: { by: 'gov', none: ['lark', 'dunmore'], aur: ['ambrel'], pir: ['cass'], reb: ['hobbs'], fed: ['pell'] }, named: 0.5 });
say('lark', 'rumour.price', [
  `Lark Ashe: "{cargo|Goods} are at {amount} on {planet|a port nearby}, chief. Out the lane and left at the gas giant."`,
  `Lark Ashe: "{planet|A port up the lane} wants {cargo|goods}, {amount} a ton. You can see my light's steady, so it's true."`,
  `Lark Ashe: "It's {amount} for {cargo|goods} at {planet|a port nearby}. Go now, chief. I know, my people say never hurry, and I hurry."`,
]);
say('ambrel', 'rumour.price', [
  `Lucine Ambrel: "The Court's paying {amount} for {cargo|goods} at {planet|a port nearby}. Here, I'll draw you the way."`,
  `Lucine Ambrel: "{cargo|Goods}, {amount}, {planet|a port nearby}. A tithe clerk said it once in my hearing, my dear, and I don't forget what I hear."`,
]);
say('hobbs', 'rumour.price', [`Ma Hobbs: "{planet|A port nearby} is paying {amount} for {cargo|goods}. My cousin's there and she'd not lie about a price."`]);
say('pell', 'rumour.price', [`Mr. Pell: "I'm told {cargo|goods} fetch {amount} at {planet|a port nearby}. It was said at this counter, so I repeat it."`]);
say('cass', 'rumour.price', [`Three-Finger Cass: "{cargo|Goods} go for {amount} at {planet|a port nearby}. Tell you what, that one's free."`]);
say('dunmore', 'rumour.price', [`Dunmore: "{cargo|Goods}, {amount}, {planet|a port nearby}. That's, er, nine credits' worth of words."`]);
who('rumour.haven', { who: { by: 'gov', none: ['lark'], reb: ['loam'], pir: ['cass'] }, named: 0.5 });
say('lark', 'rumour.haven', [`Lark Ashe: "There's a haven in {system|a system out that way}. I'd take you, chief, but I get lost on a pad."`]);
say('loam', 'rumour.haven', [`Old Eben Loam: "I knew the haven at {system|a system out that way} when I ran cargo I shouldn't have, and they still sing there."`]);
say('cass', 'rumour.haven', [`Three-Finger Cass: "There's another haven at {system|a system nearby}, with worse beer."`]);
who('rumour.rival', { who: { by: 'gov', none: ['dunmore'] }, named: 0.5 });
say('dunmore', 'rumour.rival', [`Dunmore: "{rival|That other captain} was in Tuesday. Asked which way you'd gone, and I said north. Was that wrong?"`]);
who('cast.fence', { who: ['tallow'], named: 1, anyGov: true });
say('tallow', 'cast.fence', K['cast.fence']);
who('cast.inspector', { who: ['prynne'], named: 1, anyGov: true });
say('prynne', 'cast.inspector', K['cast.inspector']);
who('hail.duel', { who: { by: 'persona', sport: ['rival_sport'], ledger: ['rival_ledger'], showman: ['rival_showman'], veteran: ['rival_veteran'], friend: ['rival_friend'], fatalist: ['rival_fatalist'] }, named: 1, anyGov: true });
say('rival_sport', 'hail.duel', K['hail.duel'].sport);
say('rival_ledger', 'hail.duel', K['hail.duel'].ledger);
say('rival_showman', 'hail.duel', K['hail.duel'].showman);
say('rival_veteran', 'hail.duel', K['hail.duel'].veteran);
say('rival_friend', 'hail.duel', K['hail.duel'].friend);
say('rival_fatalist', 'hail.duel', K['hail.duel'].fatalist);
who('hail.planet', { who: { by: 'mood', defiant: ['flint'], frightened: ['stile'], bargaining: ['belcrane'] }, named: 0.6, anyGov: true });
say('flint', 'hail.planet', [
  `"No. {planet|This port} pays dues to its own board and to no one else. The wing's going up."`,
  `"I dug the first berth of this harbour with a rock drill. You'll not have {amount|tribute} out of it."`,
  `"You filed no landing form and now you want tribute. Er. No. Our fighters are launching."`,
  `"We've paid for a defence wing and we mean to get our use of it."`,
  `"{planet|This port} has seen off bigger ships than yours, and the answer's no."`,
  `"Er. The board met for one minute. It's no, outsider, and the wing's already up."`,
]);
say('stile', 'hail.planet', [
  `"Please. We're miners. We've two patrol boats and I've sent them both up, and I wish I hadn't."`,
  `"The council's gone to the shelter and left me the comm. I'm the deputy clerk, and I can't agree to {amount|that}."`,
  `"We can't pay {amount|that} a day and still eat. The militia's launching because we couldn't think what else to do."`,
  `"There are three hundred of us on {planet|this world}, and none of us counts for much alone. I'm only telling you so that you know."`,
  `"The council voted. Four for paying you and five against. The five have launched, and I'm sorry."`,
  `"Two boats. One, two. That's all we have, outsider, and one was on blocks this morning."`,
  `"I've turned the hall lamps down. I can't think near a bright one, none of my kind can. The answer's still no."`,
]);
say('belcrane', 'hail.planet', [
  `"{amount|That} a day's too much. Say half, and my fighters stay in the shed."`,
  `"We already pay a tithe, a levy and a harbour due. You'd be fourth in the queue."`,
  `"Beat the defence wing and we'll talk about a figure. They're my nephews, so not too rough."`,
  `"The last ship that took our money for protection was never seen again. Show me you can hold the lane first."`,
  `"I've a board meeting at four. Make it half of {amount|that} and I'll have it minuted by five."`,
  `"That noise is a knife on a stone, and I think better with it. Now, {amount|your figure} is steep."`,
]);
who('hail.prize', { who: ['brisk'], named: 1, anyGov: true });
// The rival offers a contest that is not a duel: a race to a port, or a wager on the books.
K['hail.contest.race'] = [
  `"{rival|A rival captain} here. A race: first on the pad at {planet|the next port}, {nWord|a few} jump{s|s} off, takes {amount|the stake}."`,
  `"I'm bound for {planet|the next port} and so are you. {amount|A stake} says I'm down first."`,
  `"First keel on the pad at {planet|the next port} takes {amount|the stake}. It's {nWord|a few} jump{s|s}, and I've the faster drive."`,
  `"Race you to {planet|the next port}, in {system|the next system}. {amount|A stake} to the winner."`,
  `"{amount|A stake} on who lands at {planet|the next port} first. Will you fly it?"`,
];
K['hail.contest.wager'] = [
  `"A trader's wager: whoever clears more on the books in {n|thirty} minutes takes {amount|the stake}. Jobs count."`,
  `"{n|Thirty} minutes, and the better profit takes {amount|the stake} off the other. Are you in?"`,
  `"I'll back my margins against yours. {amount|A stake}, counted in {n|thirty} minutes."`,
  `"{rival|A rival captain} here. {amount|A stake} says I out-earn you over the next {n|thirty} minutes."`,
  `"Trade and jobs both count. Most cleared in {n|thirty} minutes wins {amount|the stake}."`,
];
K['reply.contest.decline'] = [
  `Declined {rival|the rival}'s wager.`,
  `We turned down {rival|the rival}'s challenge.`,
  `No wager with {rival|the rival} today.`,
  `{rival|The rival} offered a contest and we passed.`,
];
K['reply.contest.race'] = [
  `Racing {rival|the rival} to {planet|the next port} for {amount|a stake}.`,
  `The race is on: {planet|the next port}, {amount|a stake} to whoever lands first.`,
  `We took {rival|the rival}'s race to {planet|the next port}.`,
  `Full drive for {planet|the next port}. {rival|The rival} is racing us for {amount|a stake}.`,
];
K['reply.contest.wager'] = [
  `A wager with {rival|the rival}: most cleared in {n|thirty} minutes takes {amount|the stake}.`,
  `We took {rival|the rival}'s wager. The books are counted in {n|thirty} minutes.`,
  `{amount|A stake} riding on the next {n|thirty} minutes of trade, against {rival|the rival}.`,
  `Wager accepted with {rival|the rival}.`,
];
K['log.contest.won'] = { by: 'kind',
  race: [`We beat {rival|the rival} to {planet|the pad} and took {amount|the stake}.`, `First down at {planet|the port}. {rival|The rival} pays {amount|the stake}.`, `Won the race to {planet|the port}: {amount|the stake} from {rival|the rival}.`],
  wager: [`We out-earned {rival|the rival} and took {amount|the stake}.`, `The wager is ours: {amount|the stake} from {rival|the rival}.`, `Our books beat {rival|the rival}'s, for {amount|the stake}.`],
  _: [`We won the contest with {rival|the rival}: {amount|the stake}.`, `{rival|The rival} lost the wager and paid {amount|the stake}.`, `Contest won against {rival|the rival}.`],
};
K['log.contest.lost'] = { by: 'kind',
  race: [`{rival|The rival} reached {planet|the pad} first, and we paid {amount|the stake}.`, `Lost the race to {planet|the port}, and {amount|the stake} with it.`, `{rival|The rival} was down at {planet|the port} before us.`],
  wager: [`{rival|The rival} out-earned us, and we paid {amount|the stake}.`, `We lost the wager and {amount|the stake} to {rival|the rival}.`, `{rival|The rival}'s books beat ours.`],
  _: [`We lost the contest with {rival|the rival}: {amount|the stake}.`, `{rival|The rival} won the wager and took {amount|the stake}.`, `Contest lost to {rival|the rival}.`],
};
// A pursuer we could not outrun.
K['log.caught'] = [
  `Can't shake {name|them}. The drive's locked, so we're turning to fight.`,
  `{name|The pursuer} has us. Turning to fight.`,
  `We couldn't outrun {name|them}. Guns out.`,
  `{name|They} caught us before the jump point. Coming about.`,
];
// A demand that we strike, and the boarding that follows. New kinds, for the sim to ask for when it wants them.
K['call.demand'] = [`Strike your colours and we stop firing.`, `Cut your drive and stand to.`, `You're beaten. Strike.`, `Colours down, or we finish it.`, `Shut your guns down and we'll talk.`];
K['call.board'] = [`Boarders away.`, `Going across.`, `Hold their lock. We're coming aboard.`, `Pods out.`, `Boarding party, with me.`];
// ----------------------------------------------------------------------- after the story is over
// The people of the arcs and the strings, met again once their business with us is done: a call on the
// comm, or a word at a bar. Kinds are after.<id>; each has one speaker.
K['after.marr'] = [
  `Commander Marr: "So. You're still flying. I've a new admiral, and he's worse than the last one."`,
  `Commander Marr: "I kept that chart of Voss's. It's on my wall, and I look at it more than I should."`,
  `Commander Marr: "No work today. I'm told to say the Navy is grateful, so I've said it."`,
  `Commander Marr: "If you go through, send word back. It can't be done, and I'd like it tried."`,
];
K['after.wick'] = [
  `Wick: "They've given me a desk and a chart room. See, it's the first place I've had with a door I can shut."`,
  `Wick: "I still plot the Rim out of habit. Nobody's sailing the routes now, and I'm glad of it."`,
  `Wick: "I wrote to the families of the Late Frost. Two wrote back, and one of them was kind."`,
  `Wick: "If you see Dagny out past the beacons, tell her the radio she gave me still works."`,
];
K['after.dray'] = [
  `Ansel Dray: "The armistice is in its third month. Well. I knock on the desk every morning, and it's holding."`,
  `Ansel Dray: "I've been asked to a thirteenth conference. It's about fishing rights, which is a relief."`,
  `Ansel Dray: "Don't call me sir. They've made me under-secretary, and I've asked them not to say it either."`,
  `Ansel Dray: "The envoy sends her regards. She also sends back my umbrella, which I never thought to... well."`,
];
K['after.corrow'] = [
  `Envoy Corrow: "They gave me the medal. ... It's smaller than I expected, and I wear it to bed."`,
  `Envoy Corrow: "I went to see where Sera's frigate went down. ... There's a lamp there now. I mean, I lit it."`,
  `Envoy Corrow: "Both navies have agreed on a date for the war's first battle. They split the difference. Ha!"`,
  `Envoy Corrow: "Citizen. Sit, there's tea, and for once the cups are clean."`,
];
K['after.solenne'] = [
  `Dr. Solenne: "The curve's flat, eh? Flat for six weeks. I check it twice a day and it stays flat."`,
  `Dr. Solenne: "The board gave me a ship. A small one, and she's mine on paper. Apricot?"`,
  `Dr. Solenne: "I've written the whole thing up and nobody will print it. Don't interrupt. I'm still angry."`,
  `Dr. Solenne: "Have you washed your hands? I ask everyone now. It's become a habit."`,
];
K['after.tallow'] = [
  `Nessa Tallow: "The coin's all gone to lead. I kept one, you know, and it weighs what a coin should."`,
  `Nessa Tallow: "Trade's honest again, for a haven. Half price for anything stolen, sunshine, same as before."`,
  `Nessa Tallow: "Three captains came in last week who used to be kings. None of them could tell me why."`,
  `Nessa Tallow: "Stang's opened an assay office two doors down. Mark me, I send her all my doubtful pieces."`,
];
K['after.stang'] = [
  `Odile Stang: "Everything weighs what it should now. I check, you know. I check most mornings."`,
  `Odile Stang: "Tallow's sent over a crate of coin to assay. It's lead. Lead, all of it. Noted."`,
  `Odile Stang: "I took the long train home last month, the one with nine stops. It was still there."`,
  `Odile Stang: "Don't thank me again, visitor. Sit down and have something to eat."`,
];
K['after.oriel'] = [
  `Lector Oriel: "You there. All four thousand lit, as of the last letters. Four thousand! I counted the replies."`,
  `Lector Oriel: "The Court has asked me who put the lamps out. So. I told them an outsider relit them, and left it there."`,
  `Lector Oriel: "I keep the last lamp myself now. It's nine hundred steps up, and I like every one."`,
  `Lector Oriel: "Look here, I still don't know what you'll carry through. Think of somewhere kind, as I told you."`,
];
K['after.orme'] = [
  `Sub-Registrar Orme: "Master! My marrow took first this year. I mean, there were only three entries, but first."`,
  `Sub-Registrar Orme: "Your Letter's on file in three places. I checked last week, and then I checked again."`,
  `Sub-Registrar Orme: "The Lane Office has no work for you today. I'm told to say so on a form, so here it is."`,
  `Sub-Registrar Orme: "I was humming just now. Sorry. It's been a quiet month on the border, and that's your doing."`,
];
K['after.fallow'] = [
  `Speaker Fallow: "Now, pet, what are you flying these days? I ask everybody, and you most of all."`,
  `Speaker Fallow: "The harvest's in. Second good one running. Hobbs has stew on, and you're expected."`,
  `Speaker Fallow: "The assembly still argues about you. Ha! Nine to eight, last I counted, the same as before."`,
  `Speaker Fallow: "Abel's taken up chess by post with some old man on the Rim. He says he's winning."`,
];
K['after.vantis'] = [
  `Legate Vantis: "Outsider. Listen, I've been given the medal. I've not yet worked out who arranged it."`,
  `Legate Vantis: "The Archon's successor reads every file. I'd be obliged if you stayed out of them this season."`,
  `Legate Vantis: "There's a lamp in your name in the long hall. I pass it most days, and it's kept trimmed."`,
  `Legate Vantis: "My son wrote. One line, but he wrote. I thought you'd not mind my saying so."`,
];
K['after.hythe'] = [
  `Underwriter Hythe: "Kid! Your Seal's good on every pad, I mean, I check the register myself."`,
  `Underwriter Hythe: "Kit Sorrel made a payment. On time! I've had it framed, which is my joke about it."`,
  `Underwriter Hythe: "The board wants to know what you'd cost to insure now. I've told them not to ask."`,
  `Underwriter Hythe: "No work today. Sit, though. Don't rush off, I never do."`,
];
K['after.rusk'] = [
  `Orla Rusk: "PET! Your chair's still here. Somebody tried to sit in it and I drew a line through his name."`,
  `Orla Rusk: "I've drawn your ship four times now. Honest, she's changed every time I look."`,
  `Orla Rusk: "The Table's quiet this month. Typical, the minute it's quiet they all start cheating at cards."`,
  `Orla Rusk: "My brother's home, off the exchange you walked over. He says to stand you a drink, so that's two."`,
];
who('after.marr', { who: ['marr'], named: 1, anyGov: true });
who('after.wick', { who: ['wick'], named: 1, anyGov: true });
who('after.dray', { who: ['dray'], named: 1, anyGov: true });
who('after.corrow', { who: ['corrow'], named: 1, anyGov: true });
who('after.solenne', { who: ['solenne'], named: 1, anyGov: true });
who('after.tallow', { who: ['tallow'], named: 1, anyGov: true });
who('after.stang', { who: ['stang'], named: 1, anyGov: true });
who('after.oriel', { who: ['oriel'], named: 1, anyGov: true });
who('after.orme', { who: ['orme'], named: 1, anyGov: true });
who('after.fallow', { who: ['fallow'], named: 1, anyGov: true });
who('after.vantis', { who: ['vantis'], named: 1, anyGov: true });
who('after.hythe', { who: ['hythe'], named: 1, anyGov: true });
who('after.rusk', { who: ['rusk'], named: 1, anyGov: true });
// Chapter one, after the day (story.js 1.9): three outcomes, each with what the chapter's people say about it when we next
// meet them, and Teller's entry for the file. `won`: we went in with Reeve Pike and the white hull is wreckage; Pike lives,
// the world stands, the two boats on the pad lifted. `lost`: we went in and were beaten or too late; Pike is dead and the
// world is cleared. `clear`: we stood clear; Pike went in alone and died, and the world is cleared. Ask for one person with
// ctx.who (lineBy(id, 'after.day.won')); the first person listed for each is the default.
K['after.day.won'] = [
  `Reeve Pike: "{ship|Right}. I'm still here, which wasn't the plan. Both boats lifted and I counted every one of them off the pad."`,
  `Reeve Pike: "Right. I've a plot paid for by the chapel and I'm not using it this year. I'm having a bath instead."`,
  `Reeve Pike: "{ship|Right}. The pad's empty and the farm children are back at school tomorrow. I'll stand you a bath when I've had mine."`,
];
say('pike', 'after.day.won', K['after.day.won']);
say('harrow', 'after.day.won', [`Militia Captain Harrow: "Ah. You went in with him, boss. He'd have gone alone and he'd be dead. I've put your ship's name in the log."`,
  `Militia Captain Harrow: "The white ship's in pieces over the farms and there's Tolm crews queueing for it already. I'd not stand between them and a wreck."`]);
say('hobbs', 'after.day.won', [`Ma Hobbs: "Sit. You're eating. Mose has told it three times tonight and the white ship's bigger every time."`,
  `Ma Hobbs: "First things first, mate. This one's paid for. Somebody off that pad left the money on the counter for whoever flew in with Mose."`]);
say('kit', 'after.day.won', [`Kit Sorrel: "Cap, every boat came back. Every one, you know. My sisters are going to hear about this whether they like it or not."`,
  `Kit Sorrel: "I'm still on the loan, and I'd do it again tomorrow. Net Thirty's got a scorch down her side and I'm leaving it there."`]);
say('fallow', 'after.day.won', [`Speaker Fallow: "Now, pet. The minute reads: one white hull destroyed, the Notice broken, the world standing. All by the book."`,
  `Speaker Fallow: "Now. The Federation has written to the assembly about an incident. I've written back asking which one."`]);
who('after.day.won', { only: true, who: ['pike', 'harrow', 'hobbs', 'kit', 'fallow'], named: 1, anyGov: true });
K['after.day.lost'] = [
  `Militia Captain Harrow: "Pike's boat's gone and the world's dark. You went in with him, boss. I'll see the assembly hears that part."`,
  `Militia Captain Harrow: "I've been up since yesterday writing him up. You were behind him when it went. I put that in, because it's true."`,
  `Militia Captain Harrow: "We put him in the plot by the chapel that he'd paid for. You're welcome there when you're over the farms, boss."`,
];
say('harrow', 'after.day.lost', K['after.day.lost']);
say('hobbs', 'after.day.lost', [`Ma Hobbs: "Sit and eat something. Mose paid for his plot years back. The chapel's asked who'll carry him, and you're on the list."`,
  `Ma Hobbs: "Don't pay for that. I mean it, mate. You went in. Plenty with bigger guns didn't."`]);
say('kit', 'after.day.lost', [`Kit Sorrel: "Cap. They'll tell you we lost. We got some off that pad before it came down, and they're people, you know."`,
  `Kit Sorrel: "I've eleven boats and four families sleeping in them. I can't haul for a while. I'm not sorry we tried."`]);
say('fallow', 'after.day.lost', [`Speaker Fallow: "Now. The minute reads: Reeve Pike, lost in the defence of the pad. I've put your ship's name under his and it stays there."`,
  `Speaker Fallow: "By the book, the Notice ran and the world is cleared. The book doesn't say who stood in front of it. I do."`]);
say('prynne', 'after.day.lost', [`Inspector Prynne: "Customs. I watched it on the scope. The militia boat and you, and then only you. I've filed it as I saw it."`,
  `Inspector Prynne: "I'm told to log the world as cleared without incident. I've logged the incident. Somebody will send it back."`]);
who('after.day.lost', { only: true, who: ['harrow', 'hobbs', 'kit', 'fallow', 'prynne'], named: 1, anyGov: true });
K['after.day.clear'] = [
  `Ma Hobbs: "You'll eat, and you'll pay for it this time. Mose went in on his own. That's all I'm going to say about it."`,
  `Ma Hobbs: "Stew's on. Mose's stool is by the door, and I'm leaving it empty a while. Sit anywhere else."`,
  `Ma Hobbs: "I'll serve you, mate, because it's my bar and I serve everybody. Don't ask me to talk about the day."`,
];
say('hobbs', 'after.day.clear', K['after.day.clear']);
say('harrow', 'after.day.clear', [`Militia Captain Harrow: "You stood off. I don't want to hear why, boss. I've his boat to write up and nine farms with no lights on."`,
  `Militia Captain Harrow: "Pike went in alone. He always said he would. I'd hoped he'd be wrong about the alone part."`]);
say('fallow', 'after.day.clear', [`Speaker Fallow: "Now, pet. By the book you weren't obliged to go in. I've looked it up. I looked twice."`,
  `Speaker Fallow: "The assembly read the names from that world tonight. It took most of an hour. You'd want to know that."`]);
say('prynne', 'after.day.clear', [`Inspector Prynne: "The Office has the world marked cleared. I signed it. I read all of it before I did, for what that's worth."`,
  `Inspector Prynne: "You kept clear, and on paper that's correct. I've a cutter full of people who watched it and want a word with you."`]);
say('bale', 'after.day.clear', [`Commander Bale: "The day passed without an incident involving Federation ships. That's the report. I'd baked for the squadron and they barely ate."`,
  `Commander Bale: "You stood clear. Good. That's the agreement, and it's kept. I'm told I'm to thank you for it."`]);
who('after.day.clear', { only: true, who: ['hobbs', 'harrow', 'fallow', 'prynne', 'bale'], named: 1, anyGov: true });
// Teller's entry for the file, one per outcome.
K['log.after.day.won'] = [
  `The white hull is wreckage over {planet|the world}. Reeve Pike's boat made the pad and both boats lifted. The Notice is broken and the file says so.`,
  `We went in beside Reeve Pike and the white hull broke up. {planet|The world} is answering on every channel.`,
  `Notice broken at {planet|the world}. The white hull is destroyed, Reeve Pike is alive, and the pad is empty of boats because they all got off it.`,
];
K['log.after.day.lost'] = [
  `We went in with Reeve Pike and we lost. His boat is gone and {planet|the world} is dark. The file has it as fought and lost.`,
  `Reeve Pike's boat is wreckage and {planet|the world} is cleared. We fought beside him to the end of the eight minutes and came out holed.`,
  `The white hull came through us. {planet|The world} isn't answering. The file reads: went in, beaten, Reeve Pike lost.`,
];
K['log.after.day.clear'] = [
  `We kept clear of {planet|the world}. Reeve Pike went in alone. His boat is gone and the world is cleared.`,
  `We stood off from {planet|the world} for the whole eight minutes. The two boats on the pad didn't lift. The file reads: stood clear.`,
  `{planet|The world} is cleared and Reeve Pike is dead. We were in the next system when it happened.`,
];
// A Rhask pack lead calls the hunt.
K['hail.pack'] = [
  `"This is the pack lead. There are {n|six} of us and one of you. {amount|Pay}, and we let you walk away slowly."`,
  `"You've seen one of us. The rest are behind you. Don't run."`,
  `"The pack has your trail. Hold your course and pay {amount|the toll}, and nobody chases anybody."`,
  `"We hunt as one. Strike to me and you've struck to all of us, and it ends there."`,
  `"You held course when you saw us. Good. Most run, and that goes badly for them."`,
];
K['call.pack'] = [`Pack, on me.`, `It's running. All of you, after it.`, `Spread wide. Drive it toward the others.`, `Leader eats first. Take the engines.`, `Close the ring.`, `Port side, where we tested it. Go.`, `Don't lose it. Stay on the trail.`];
// A Tolm crew that has come for the ship, not the cargo.
K['hail.strip'] = [
  `"That's good plating. Six bays, and two of them new. I'll have the plating and the bays, and you can keep the cargo."`,
  `"I've looked your hull over. Stern plate, both drive housings and the forward bays. Cut your drive and we'll take them off cleanly."`,
  `"We don't want your freight. We want your ship in pieces. Stand to and you keep the piece you're sitting in."`,
  `"There's a queue behind me, and every one of them needs a bigger hull. Yours is the right size for the first of them."`,
  `"{amount|Pay}, or we strip her where she drifts. I'd as soon strip her."`,
];
K['call.strip'] = [`Bays first, then the plate.`, `Mind that turret. I want it whole.`, `Cut along the frame, not through it.`, `Leave the cargo. Take the drive housing.`, `That's a good bay. Unbolt it, don't burn it.`, `Strip her to the ribs.`];
K['call.salvage'] = [`A wreck. Everyone in, it's ours.`, `Still warm. Strip it before the others come.`, `Hull's sound. Take all of it.`, `There's crew aboard. They're not our business. The plate is.`, `Make it a wreck and then it's salvage.`, `Mine. I was here first.`];
// A Sirren flock that takes ships home.
K['hail.nest'] = [
  `"I've forty chicks in the nest and they are hungry. It isn't anything you did. Your ship is the right size."`,
  `"You will be towed to the nest. Don't fight the lines and nothing more will be broken on the way."`,
  `"My young must eat, and a hull like yours feeds them for a season. I bear you no ill will at all."`,
  `"The flock has chosen you. You were the biggest. That's all it is."`,
  `"{amount|A ransom} buys the lines cut. I'd take it, the nest can wait one more day."`,
];
K['call.tow'] = [`Lines on. Take her home.`, `She's dead in space. Hook her.`, `Gently. The chicks want her whole.`, `Tow's fast. Turn for the nest.`, `Keep the escorts off the lines.`, `All together, on the big one.`];
K['call.nest'] = [`The nest is raided. Everyone back.`, `Cover the young.`, `They're at the nest. Leave the tow.`, `Get between them and the chicks.`, `Not the nest. Anything but the nest.`];
// An Oolan ship discharges.
K['hail.shock'] = [
  `"We're sorry. That wasn't meant. You came too close, and it happens when we're startled."`,
  `"Your drive will come back in a while. We can't stay, the current's taking us on."`,
  `"Please keep your distance. We sting without choosing to, and then we're sorry for it."`,
  `"That was us, and we apologise. You're dead in space until it wears off, and somebody else may find you first."`,
  `"There's no hurry and there's no malice. Stand off, and nothing more will happen."`,
];
K['call.shock'] = [`Too close. Discharging.`, `Sorry. That wasn't meant.`, `It's done. Drift on.`, `Their engines are out. Leave them.`, `Stand off from us, please.`, `We're startled. Mind the sting.`];
// A Kessin swarm that holds a ship where it is.
K['hail.swarm'] = [
  `"You are held. Twelve ships, one order. Cut your drive and wait for the wing leader."`,
  `"The swarm has you on every side. None of us will move until we are told to, so you will not move either."`,
  `"This is not a threat. It is a formation, and you are inside it."`,
  `"We'll hold you here until the nest's share is paid: {amount|a toll}."`,
];
K['call.swarm'] = [`Close the formation.`, `All ships, hold them.`, `No one breaks the line.`, `Fill the gap. Now.`, `Hold station. Wait for the order.`, `One mind. Tighten up.`];
// Humans, who have a price.
K['hail.buyoff'] = [
  `"Here's my price. {amount|Make me an offer} and I turn round and never saw you."`,
  `"I'm paid to stop you. Pay me more than they did, {amount|say double}, and I'm paid to let you by."`,
  `"Everybody's got a figure. Mine's {amount|not small}. Send it and this fight's over."`,
  `"I don't hate you and I don't love them. {amount|Money} settles which side I'm on today."`,
  `"This has stopped paying. {amount|Make it worth my while} and I'll take my ships home."`,
];
K['reply.buyoff.pay'] = [
  `Paid {name|them} {amount|their price} to go away, and they went.`,
  `{amount|The buy-off} to {name|the other captain}. They turned for the jump point at once.`,
  `Bought {name|them} off for {amount|a price}. They'll be back when it's spent.`,
  `We paid {name|them} to change their mind.`,
];
K['reply.buyoff.refuse'] = [
  `We wouldn't meet {name|their} price. The fight goes on.`,
  `No buy-off for {name|them}. They've raised their shields again.`,
  `Refused to pay {name|them} off.`,
];
K['call.buyoff'] = [`Name a figure and I'm gone.`, `What's it worth to you if I leave?`, `I can be bought. Quickly, though.`, `This isn't paying. Make me an offer.`, `Double what they gave me and I'm yours.`];
K['hail.betray'] = [
  `"Nothing personal. They offered {amount|more}. I'm on the other side as of now."`,
  `"You paid by the day. They've paid for the month. Stand clear of my guns."`,
  `"I've sold your course to the people behind you. It was a fair price."`,
  `"I said I'd stay as long as it paid. It's stopped paying."`,
  `"Someone made a better offer for your ship than you made for my loyalty."`,
];
K['call.betray'] = [`Sorry. Better offer.`, `I'm with them now.`, `It was only ever the money.`, `They pay more. Turning on the flagship.`, `Contract's ended. Firing.`];
K['hail.bribe'] = [
  `"This could all go away for {amount|a consideration}. I've a family, and the pay here is poor."`,
  `"I haven't written anything down yet. {amount|A small sum} and I don't."`,
  `"The fine's a great deal more than {amount|what I'd take} to forget it."`,
  `"There's the official way, and there's {amount|my way}, which is quicker for us both."`,
  `"Everything in this office has a price, and I'm the cheapest thing in it."`,
];
K['call.bribe'] = [`We could settle this privately.`, `There's a cheaper way than the fine.`, `Make it worth my while and I saw nothing.`, `I could lose this report.`];
// The saga remembers.
K['saga.towed-to-nest'] = [
  `A Sirren flock disabled us in {sys|this system} and took the ship in tow for their nest.`,
  `Dead in space in {sys|this system}, with lines on us and a flock pulling. They said their young were hungry.`,
  `{name|A Sirren matriarch} had us towed toward her nest from {sys|this system}.`,
];
K['saga.nest-raided'] = [
  `We raided a Sirren nest in {sys|this system} and cut a towed ship free.`,
  `Found the nest in {sys|this system}. The flock left everything to defend the young, and we took back what they had taken.`,
  `A Sirren nest in {sys|this system}, hulks moored all round it. We broke the lines on one.`,
];
K['saga.stripped-by-crabs'] = [
  `A Tolm crew stripped us in {sys|this system}: plating and {n|two} bays gone, cargo untouched.`,
  `Tolm salvagers took the stern plate and the bay fittings in {sys|this system} and left us the hold.`,
  `{name|A Tolm captain} looked our hull over in {sys|this system} and then took most of it.`,
];
K['saga.pack-ran-us-down'] = [
  `We ran from a Rhask pack in {sys|this system}, and that was the mistake. They ran us down.`,
  `A Rhask pack of {n|six} chased us the length of {sys|the system} and caught us at the jump point.`,
  `{name|A Rhask pack lead} hunted us through {sys|this system}. We should have held our course.`,
];
K['saga.swarm-held'] = [
  `A Kessin swarm held us in {sys|this system}, twelve ships in formation and not one of them out of place.`,
  `Boxed in by a Kessin wing in {sys|this system} until the toll was paid.`,
  `Held in {sys|this system} by a swarm that would not break its line for anything we did.`,
];
K['saga.bought-off'] = [
  `We bought {name|a human captain} off in {sys|this system} for {amount|a price}. It held for the day.`,
  `{name|A pirate} named a price to leave us alone in {sys|this system}, and we paid it.`,
  `{name|The other captain} quit the fight in {sys|this system} when it stopped paying.`,
];
K['saga.betrayed'] = [
  `{name|An escort} sold us out in {sys|this system} for a better offer.`,
  `Betrayed in {sys|this system}: {name|a hired captain} turned her guns on us for {amount|somebody else's money}.`,
  `{name|A human captain} changed sides in the middle of the fight in {sys|this system}.`,
];
// ------------------------------------------------------------------------- a ship we helped hails
// We helped another ship beat a pirate, and she opens a channel. By who she is: ctx.species (a people),
// ctx.role (patrol, militia, merchant, liner, rival, victim), ctx.manner (gruff, nervous, cheery, weary) and
// ctx.gov. All of them are optional, and every pool has lines that need no fields.
K['hail.thanks.gift'] = { by: ['species', 'role', 'manner', 'gov'],
  crust: [`"You fought well, and that's a sound hull. The wreck is yours to strip. I'll not touch it, and I'm sending {gift|a share} besides."`, `"Salvage rights on that hulk are yours. Among my people that's worth more than {amount|credits}."`],
  jelly: [`"Thank you. There's no hurry about it, but {amount|a fee} is coming across to you now."`, `"You can see my light. That's gratitude, and {gift|what we can spare} goes with it."`],
  insect: [`"A debt, logged: this vessel to yours, {amount|in credits}. The nest pays what it owes."`, `"Assistance received and entered. {gift|Payment} is transferred, and the roster shows you as useful."`],
  lizard: [`"That was warm of you. Take {gift|some of the cargo}. I'd have dumped it to get away in any case."`, `"We'd have dropped the lot and run. You saved the freight, so {amount|part of it} is yours."`],
  raptor: [`"You stood with us and you didn't run. The pack splits evenly, so here's your share: {amount|one part}."`, `"You hunted beside us. You eat with us. {gift|A share} is coming over."`],
  avian: [`"I saw how you flew, and I'll remember it. {gift|A gift} from the flock, and it was well done."`, `"The whole flight saw that. {amount|This} is yours, and so is our good word, which lasts longer."`],
  patrol: [`"Patrol to your ship: that was well done. I'm authorised to pay a spotter's fee of {amount|the standard sum}."`, `"You saved me a report. There's {amount|a bounty share} in it for you, by regulation."`],
  militia: [`"Thank you. The farms can't pay much, but {gift|what's in the militia chest} is yours."`, `"We're short of everything but thanks. Take {amount|this}, and come by for supper."`],
  merchant: [`"You saved the cargo and likely the crew. {amount|This} is from the owners, and it isn't enough."`, `"I can't pay what that was worth. I can pay {amount|this}, and I'm sending a repair crew over."`],
  liner: [`"Forty passengers saw that from the saloon windows. The company sends {amount|its thanks}, and they send a collection."`, `"My passengers have passed a hat. It's {amount|more than I'd have guessed}, and it's yours."`],
  victim: [`"They'd taken everything already. Here's {gift|what they dropped}. You've more right to it than they had."`, `"I've nothing left but fuel. Take {gift|a jump's worth}, with my thanks."`],
  _: [`"Thank you. {amount|Something for your trouble} is on its way across."`, `"You didn't have to come. Take {gift|this}, with our thanks."`, `"We'd have been lost. I'm sending {amount|what I can}."`, `"That's twice the help I expected. Please take {gift|a share of the cargo}."`],
};
K['hail.thanks.tip'] = { by: ['species', 'role', 'manner'],
  avian: [`"I'll pay you in something I heard, word for word: {rumour|there's work up the lane for a ship like yours}."`, `"I forget nothing I'm told, so take this for it: {rumour|a port nearby is paying well this week}."`],
  jelly: [`"I've no cargo to give, but I know this, and my light's steady: {rumour|prices are better one jump on}."`],
  insect: [`"Information, in payment: {rumour|a convoy is forming nearby and wants an escort}. I followed it to its source."`],
  crust: [`"There's a wreck you'll want to know about. {rumour|It's a few jumps off and nobody's claimed it}."`],
  patrol: [`"I can't pay you. I can tell you this, off the record: {rumour|the raiders are working the next system}."`],
  merchant: [`"I can't spare credits, but I can spare this: {rumour|there's a shortage one port on, and they're paying}."`, `"Here's something worth more than a tip. {rumour|A port up the lane is short and paying well}."`],
  _: [`"I owe you. Here's something I heard: {rumour|there's better money up the lane}."`, `"Take this for your trouble: {rumour|a port nearby is paying over the odds}."`, `"I've no money to give. I can tell you what I know: {rumour|the next system has work}."`],
};
K['hail.thanks.job'] = { by: ['species', 'role', 'manner'],
  raptor: [`"We lost a pack-mate back there and we're one short. Fly with us as far as {planet|the next port}, for a full share."`],
  lizard: [`"I'll not make {planet|port} alone, and I'd sooner not dump this cargo. Escort me in and I'll pay for it."`],
  jelly: [`"We're going on to {planet|the next port}, slowly. Come with us, and there's a fee for your patience."`],
  merchant: [`"They'll be back. See me to {planet|the next port} and it's {amount|a fair fee}."`, `"I've a cargo that can't wait for a patrol. Escort me to {planet|port} and I'll pay {amount|well}."`],
  liner: [`"I have passengers and one gun. Would you see us in to {planet|the next port}? The company pays {amount|escort rates}."`],
  patrol: [`"You can shoot. There's a warrant I can't get to, and it pays {amount|a bounty}. Ask at {planet|the next port}."`],
  militia: [`"We need a ship like yours for the harvest convoy. It sails from {planet|the next port}, and it pays."`],
  _: [`"You're the sort of ship I'd hire. Escort me to {planet|the next port} for {amount|a fee}?"`, `"I've work, if you want it: see me safely to {planet|port}."`, `"There's a job in this for you. I need an escort as far as {planet|the next port}."`],
};
K['hail.thanks.standing'] = { by: ['species', 'gov', 'role'],
  insect: [`"A commendation is entered against your registry. It took one form, and I have filed it."`],
  avian: [`"I shall say your name aloud at Court. Once said there, it is remembered."`],
  fed: [`"Federation patrol. Your assistance is logged, and your standing with us goes up for it."`, `"I'm striking a fine from your registry for that. Consider us even."`],
  reb: [`"The militia won't forget it. I'll see the assembly hears your name."`, `"There's a fine on your ship out here. I'm tearing it up."`],
  aur: [`"The Court has observed your conduct, and it is recorded in your favour."`, `"A penalty stood against you. It is withdrawn."`],
  none: [`"Harbour militia. The Guild notes the help, and your fees come down a little."`],
  _: [`"That goes on your record, and it goes in your favour."`, `"I'll put in a word for you where it counts."`, `"You've earned some standing with us today."`],
};
K['hail.thanks.friend'] = { by: ['species', 'role', 'manner'],
  crust: [`"I'll know your hull anywhere now. If you ever need plate, come to me first."`],
  avian: [`"I never forget a ship. There's a place for you at the edge of our nest, whenever you want it."`],
  raptor: [`"You're pack to us after that. Call, and we come."`],
  lizard: [`"There's a warm seat at my family's stove for you. That isn't said lightly."`],
  jelly: [`"I'll remember this for a long time. We live a long time."`],
  insect: [`"You are listed as a friend of this wing. It doesn't expire."`],
  merchant: [`"I'll remember the ship. If I can ever do you a turn on these lanes, I will."`],
  liner: [`"Every passenger aboard has your ship's name. So have I."`],
  _: [`"I won't forget this."`, `"I'll remember your ship."`, `"If we meet again, I owe you."`, `"You came when nobody else did. I'll remember that."`],
};
// "I didn't need your help."
K['hail.thanks.proud'] = { by: ['species', 'role', 'manner'],
  crust: [`"I'd measured him. He was smaller. I didn't need you, and that salvage is mine."`, `"I had my claws on that one. Next time, ask first."`],
  raptor: [`"That was our kill. The pack had it run down, and you ate first. We'll not forget that."`],
  avian: [`"The flock had him mobbed. You've spoiled a clean kill in front of everyone."`],
  insect: [`"Assistance was not requested. The formation was holding, and it would have held."`],
  rival: [`"I had him. I had him on the next pass. Don't do that again."`, `"I suppose you'll want thanking. Thank you. Now stay out of my fights."`],
  patrol: [`"Federation patrol. We had that in hand. Next time, hold your fire until you're asked."`, `"I didn't call for help. I'll have to put you in the report now."`],
  gruff: [`"I didn't need your help. I had that under control."`, `"Who asked you? I was winning."`],
  nervous: [`"I had it under control. I did. Thank you, but I did."`],
  _: [`"I didn't need your help. I had that under control!"`, `"I could have taken him. Still. It was quicker with two."`, `"I didn't ask for that. I'd have managed."`, `"That was my fight. Thanks, I suppose."`],
};
// A greedy trader finds a way to charge for it.
K['hail.thanks.bill'] = { by: ['species', 'role', 'manner'],
  merchant: [`"Your shot scorched my port side. That's {amount|a repaint}, and I'll take it now."`, `"That bounty was mine. I'd softened him up. Send over {amount|my half}."`],
  rival: [`"I was on him first, so the bounty's mine. I make it {amount|the full amount} you owe me."`],
  gruff: [`"You hit my hull twice. {amount|The repair bill} is yours."`],
  _: [`"I'm grateful, and your stray shots cost me {amount|a panel}. I'll take that in credits."`, `"Thanks. Now, about the bounty. I had him at half hull, so half of it's mine: {amount|send it over}."`, `"You fired across my bow to do that. It's {amount|a charge} for the paint."`, `"Much obliged. My time's worth {amount|something}, and you've used ten minutes of it."`],
};
K['reply.thanks.accept'] = [`Took what {name|they} offered, with thanks.`, `Accepted {name|their} thanks, and {amount|the gift}.`, `We took it. {name|They} went on their way.`, `Accepted. It's in the book.`];
K['reply.thanks.decline'] = [`Told {name|them} we wanted nothing for it.`, `We turned {name|them} down and flew on.`, `Declined. {name|They} closed the channel.`, `No, thank you. We went on.`];
K['reply.thanks.waive'] = [`We told {name|them} to keep it. They'll remember that.`, `Waived the reward. {name|They} sounded surprised.`, `Asked for nothing. Our standing with {name|them} is the better for it.`, `Let {name|them} keep their money.`];
// ------------------------------------------------------------------ four more crowd roles
// Faces for these are being drawn: bounty hunters, escort captains, local barkeeps and dock workers. Ask for
// one with who: 'crowd:any.<role>:<seed>', or let the kinds below draw them.
crowd('any.bounty_hunter', 'call.hunter', {
  _: [
    `There's a warrant on you from {govShort|a client}. Cut your drive.`,
    `{govShort|Somebody} posted you at a good price. I'd take a surrender.`,
    `Bounty work. It's nothing to me who you are, only what you fetch.`,
    `I've tracked you four systems for {govShort|a client}. Let's finish it here.`,
    `You're worth more alive, so strike and stay that way.`,
    `Warrant, registry, face. All three match. Heave to.`,
  ],
  gruff: [`I don't talk to bounties. Strike or don't.`],
  weary: [`You're my third this month and I'm tired. Come quietly.`],
  raptor: [`I've had your trail since the last beacon. Don't run, it makes this worse for you.`],
  insect: [`A warrant. I followed it from the office that issued it to you, and I don't leave a trail unfinished.`],
  crust: [`The warrant pays, and I keep the hull. I've looked at it. I'd like it.`],
  avian: [`I remember your ship from a notice two seasons old. The price has gone up since.`],
});
crowd('any.escort_captain', 'bar.hire', {
  _: [
    `"{amount} a day. I keep station, I follow orders, and I'm patched up at your expense in port."`,
    `"My ship and six gunners for {amount} a day. I leave if a day's pay is missed."`,
    `"{amount} a day. I've flown escort on this lane for nine years and I know where the raiders sit."`,
    `"I'll cover your flagship for {amount} a day. Tell me formation, defend, attack or hold, and I do it."`,
    `"{amount} a day, and a refit in port when you can afford one. It makes me worth more to you."`,
  ],
  gruff: [`"{amount} a day. I don't haggle and I don't run."`],
  cheery: [`"You'll want a second ship out there. {amount} a day, and I'm good company."`],
  lizard: [`"{amount} a day. Give me a station and a warm ship and I'll hold it till you call me off."`],
  raptor: [`"{amount} a day. Anything that runs from you, I'll catch. I can't help it, so you may as well pay for it."`],
  crust: [`"{amount} a day. I've looked your flagship over, and she's worth guarding."`],
  avian: [`"{amount} a day. I know every raider's paint on this lane, and which of them holds a grudge."`],
});
crowd('any.escort_captain', 'escort.damage', [`"I'm hit. Holding station while I can."`, `"Shields are down on my side. Cover me."`, `"Taking damage. I'm still on your wing."`, `"Hull breach. I'll need a yard after this."`]);
crowd('any.bartender_local', 'bar.tender', {
  _: [
    `The barkeep: "Job board's by the door. Rush jobs pay less if you're late."`,
    `The barkeep: "Buy the room a round and you'll hear where prices are good."`,
    `The barkeep: "Escort captains drink at the back. They hire by the day."`,
    `The barkeep: "Fuel's free with your landing fee. The outfitter's across the pad."`,
    `The barkeep: "There's been raiders on the lane out of here. Two haulers came in holed this week."`,
    `The barkeep: "If your name's bad with the port, pay it off at the harbour office before you drink."`,
    `The barkeep wipes down the counter and asks what you're carrying and where to.`,
    `The barkeep: "Quiet week. Prices haven't moved much."`,
  ],
  crust: [`The barkeep, a Tolm with her back to the wall: "That's your ship on pad two? Sound plating. What'll you have?"`],
  lizard: [`The barkeep has the stove going and stays near it. "Cold out. What can I get you?"`],
  avian: [`The barkeep repeats your order back word for word, and your last one as well.`],
  jelly: [`The barkeep's light goes a slow green while she thinks about your question. "There's no hurry. I'll tell you what I know."`],
});
crowd('any.dock_worker', 'bar.patron', {
  _: [
    `A docker: "Loaded four haulers for the same port this week. Somebody's short of something out there."`,
    `A docker: "Your port-side clamps want greasing. I noticed when we tied you down."`,
    `A docker is eating at the counter with her gloves still on. Her shift ends in ten minutes.`,
    `A docker: "A hauler came in last night with half her plating gone and all her cargo. Tolm, we reckon."`,
    `Two dockers are arguing about overtime. The union rate is on a card behind the bar.`,
    `A docker: "Pad fees go up when the port's full. Land early."`,
  ],
  crust: [`A Tolm docker knocks twice on the bar before she sits. "I unloaded you. Good bays. Who fitted them?"`],
  lizard: [`A Mesket docker is asleep against the warm side of the stove, and her crew has left her there.`],
  insect: [`A Kessin docker: "We unloaded your hold in the order of the manifest. It is the only correct order."`],
  raptor: [`Six Rhask dockers are sharing one plate and one pay packet, counted out evenly.`],
});
// ------------------------------------------------------------------------ the ship, under orders
// The player is the captain. Away from the helm, the ship flies itself under the captain's standing orders and
// can only do what it has been set to do. These are its reports to the captain: plain, brief, past tense.
// Whoever reports (REPORTER) says "we" or "I"; the lines are written with "we" and turned for an "I" reporter.
K['ai.report.quiet'] = [`Nothing to report, Captain. The ship held her course under your orders.`, `No change since you left the helm.`, `Quiet watch. Orders were followed and nothing needed you.`];
K['ai.report.trade'] = [`Traded under your orders while you were away. Net {amount|a profit}.`, `{n|Several} cargoes sold. The purse is up by {amount|a fair sum}.`, `Trade runs completed as ordered: {amount|a profit} after fuel and fees.`];
K['ai.report.fight'] = [`Fought {n|several} times under your orders. All won, and bounties are in the purse.`, `{n|Several} pirates destroyed. Bounties collected: {amount|paid}.`, `Engaged as ordered. {n|Several} kills, no losses.`];
K['ai.report.explore'] = [`Charted {n|several} new systems under your orders. Survey data is ready to sell.`, `{n|Several} systems surveyed. The chart is updated.`, `Exploration continued as ordered: {n|several} systems added.`];
K['ai.report.jobs'] = [`{n|Several} jobs completed under your orders, for {amount|their fees}.`, `Jobs taken and delivered as authorised: {n|several}.`, `Contract work done: {n|several} jobs, {amount|paid in full}.`];
K['ai.report.loss'] = [`The {ship|ship} was lost while you were away. The crew is safe and the insurers have issued a {hull|replacement}.`, `We lost the {ship|ship}. A {hull|replacement} is waiting, and the cargo is gone.`, `Ship destroyed under orders to stand and fight. Insurance has paid for a {hull|new hull}.`];
K['ai.report.beaten'] = [`We were beaten and struck our colours to {name|a pirate}. They took {amount|a purse} and let the ship go.`, `Lost a fight to {name|a stronger ship}. Cargo and {amount|credits} given up, and the hull kept.`, `Struck to {name|a pirate} when the hull was failing. It cost {amount|a purse}.`];
K['ai.report.waiting'] = [`{n|Several} things are waiting for your decision, Captain.`, `There are decisions only you can make. They are listed below.`, `Some offers were held for you. Nothing was accepted without authority.`];
K['ai.report.summary'] = [`While you were away: {amount|some} earned, {n|several} jumps made.`, `Away report: the ship followed your standing orders, and the purse changed by {amount|a small sum}.`, `Report for the time away: orders followed, {amount|earnings} added.`];
K['ai.ask.upgrade'] = [`Captain, we can afford {name|an upgrade} at {amount|its price}. Buy it?`, `{name|An outfit} is in stock here for {amount|a price we can pay}. Awaiting your order.`, `Funds are sufficient for {name|an upgrade}. Authorise the purchase?`];
K['ai.ask.hull'] = [`Captain, the yard here sells a {hull|larger hull} for {amount|a price we can meet}. Buy her?`, `We can afford a {hull|new hull}. Changing flagship needs your order.`, `A {hull|better ship} is within the purse. Awaiting your decision.`];
K['ai.ask.offer'] = [`Captain, an offer needs your answer: {name|a job}, paying {amount|a fee}.`, `{name|A job} is on the board for {amount|a fee}. It is outside standing orders, so it is held for you.`, `There is work on offer: {name|a contract}. Take it?`];
K['ai.ask.fork'] = [`Captain, {name|this job} has two roads, and the choice is yours alone.`, `A decision for you: {name|the job} can be done two ways, and each has a cost.`, `{name|This offer} branches. The ship will not choose without you.`];
K['ai.ask.hail'] = [`Captain, {name|a ship} is hailing and waiting on your answer.`, `A hail from {name|another ship}. Standing orders don't cover it.`, `{name|A ship} wants a word. Holding for your answer.`];
K['ai.ask.pardon'] = [`Captain, {govName|a government} would clear our record for {amount|a fee}. Pay it?`, `A pardon is on offer from {govShort|the authorities} for {amount|a price}. Awaiting your order.`, `We can buy off our record with {govShort|them}. It needs your say.`];
K['ai.ask.rift'] = [`Captain, the Rift is open. Crossing is your decision alone.`, `The Rift can be crossed now. The ship will not cross without your order.`, `The way across is open. Awaiting your order.`];
K['ai.declined.bounty'] = [`Not authorised to take bounties. Passed on a {amount|paying} job.`, `A bounty worth {amount|a fair sum} was offered and left. Hunting is not in the standing orders.`, `Declined a bounty: {name|a pirate}, {amount|unpaid}. No authority to hunt.`];
K['ai.declined.smuggle'] = [`Not authorised to carry contraband. Passed on a {amount|paying} run.`, `A smuggling job was offered and left. Contraband is not in the standing orders.`, `Declined {cargo|contraband} cargo. No authority to smuggle.`];
K['ai.declined.duel'] = [`{rival|The rival} offered a duel. Declined: duels need your order.`, `Declined a duel with {rival|the rival} for {amount|a stake}. Not authorised to wager the ship.`, `A challenge from {rival|the rival} was turned down under standing orders.`];
K['ai.declined.job'] = [`Passed on {name|a job} paying {amount|a fee}. It was outside standing orders.`, `Declined {name|a contract}: not authorised for that kind of work.`, `{name|A job} was offered and left for you to decide.`];
K['ai.declined.branch'] = [`{name|The job} offered a second road. Not authorised to take it, so it is held for you.`, `Declined to choose between two roads on {name|a job}. That choice is yours.`, `The other road on {name|the job} was left open. It needs your order.`];
K['ai.declined.distress'] = [`A distress call from {name|a ship} was logged and not answered. Leaving course for it needs your order.`, `Heard a mayday from {name|a merchant}. Not authorised to divert.`, `Did not answer {name|a distress call}: outside standing orders.`];
K['ai.declined.blind'] = [`A blind jump to {system|a charted system} would have saved time. Not authorised to risk the hull.`, `Took the lanes to {system|the destination}. Blind jumps need your order.`, `No blind jump made. That risk is yours to take.`];
K['ai.declined.upgrade'] = [`{name|An upgrade} was affordable at {amount|its price}. Not authorised to spend on outfits.`, `Left {name|an outfit} on the shelf. Buying is switched off in standing orders.`, `Did not buy {name|an upgrade}. It needs your order.`];
K['ai.declined.fight'] = [`Avoided {name|a stronger ship}. Standing orders are to keep the ship.`, `Did not engage {name|a pirate}: the odds were against us, and the orders are to trade.`, `Ran from {name|a fight we would have lost}, as ordered.`];
K['ai.declined.tribute'] = [`{planet|A world} could be made to pay tribute. Demanding it needs your order.`, `Did not demand tribute of {planet|a world}. Not authorised.`, `Left {planet|a weak world} alone. That decision is yours.`];
K['ai.handover.take'] = [`You have the helm, Captain.`, `Helm is yours, Captain.`, `Captain has the ship.`];
K['ai.handover.give'] = [`The ship has the helm. Standing orders: {order|as set}.`, `Flying under your standing orders: {order|as set}.`, `Helm taken. The ship will do what you have set and nothing else.`];
// @@new (tools splice new kinds, people and speaker lines in above this line)

// ---- describePlanet: entries from "Brant's Lanes: A Working Pilot's Guide", by Odalys Brant.
// What the pad is like, what to buy before you come, and now and then one thing she liked.
// The grammar: landscape, then two of (how they live, who rules, how many, how skilled), with a
// port's state taking the last place when it has one.
const P_LAND = {
  terran: [
    `Green country with a real sky, and the pad is at the edge of a town.`,
    `Hills, rivers and weather. The landing field is grass at one end.`,
    `A mild world. You can breathe on the pad and walk to the market.`,
    `Farmland to the horizon and a paved field by the river.`,
    `Temperate, wet in season, and the pad drains well.`,
    `Woods come down almost to the landing apron.`,
    `An easy approach over open country, with one beacon and no tower.`,
    `Now. Good rivers here, and I caught three trout a mile from the pad.`,
  ],
  ocean: [
    `Water to the horizon and one pad, built on piles.`,
    `The port floats. Come in slowly, because the pad moves with the swell.`,
    `Sea all round. The pad floods at spring tide, so check the table.`,
    `A chain of platforms joined by walkways, with the pad on the largest.`,
    `Salt gets into everything here. Rinse your intakes before you lift.`,
    `The approach is over open water with nothing to judge height by.`,
    `Small islands, and the port is on the only flat one.`,
    `Good fishing off the east wall of the pad. I'd stay an extra day for it.`,
  ],
  desert: [
    `Sand and rock, one town, and the pad is swept every morning.`,
    `Dry mesa country. The towns sit in the shade of the cliffs.`,
    `Hot by day and cold by night. Land at dusk if you can.`,
    `Dust gets in the intakes. Fit your filters before you come down.`,
    `A hard pan of salt makes the landing field, flat for ten miles.`,
    `Wells are marked on the approach chart, and they matter here.`,
    `The pad is in a canyon out of the wind. Mind the walls coming in.`,
    `The door of the bar is painted yellow. You can see it from the pad, and I liked that.`,
  ],
  ice: [
    `Snow and bare rock. The pad is heated and the town is underground.`,
    `A frozen world. Keep your drive warm on the pad or it won't start.`,
    `The port is cut into a glacier. Follow the lights down.`,
    `Ice to the horizon, and wind enough to push a small ship sideways.`,
    `The landing field is cleared twice a day. Outside those hours you land on snow.`,
    `Everything here is indoors, joined by tunnels from the pad.`,
    `Cold enough to crack a seal. Check yours before you open the lock.`,
    `They fish through holes in the ice a mile from the pad. Cold work, and worth it.`,
  ],
  volcanic: [
    `Black rock and vents. The pad is on the one plateau that doesn't move.`,
    `An active world. The approach changes when the lava does, so use the beacon.`,
    `Ash in the air most days. Fit filters and keep your hatches shut.`,
    `The town is roofed over against ashfall and the pad is beside it.`,
    `Hot ground. Don't park over a vent, they're marked in red.`,
    `The sky glows at night from the far range.`,
    `The pad shakes now and then. The locals don't look up.`,
    `Mining country, with ore trains running right past the landing field.`,
  ],
  gas: [
    `A platform in the upper cloud of a gas giant. There is no ground.`,
    `The port hangs in the cloud tops. Mind the crosswind on approach.`,
    `A skimming station. Fuel is drawn from the planet below it.`,
    `Cloud in every direction and a long way down. Dock on the lee side.`,
    `The station rides the wind, so its position on your chart is a guess.`,
    `Lightning in the lower decks of cloud most nights.`,
    `One docking ring and a ladder of landing lights.`,
    `You dock here, since there's nothing to land on.`,
  ],
  barren: [
    `Bare rock and no air. The port is a dome and a pad.`,
    `An airless world. Suit up before you open the outer lock.`,
    `Grey rock and craters, with the pad cut into a crater floor.`,
    `Domes joined by tubes. The landing field is outside the largest.`,
    `No weather, no water and a clear approach.`,
    `The pad is a levelled patch of rock with lights round it.`,
    `A mining settlement on a dead world. Dust clings to everything.`,
    `Low gravity. Come down gently or you'll bounce.`,
  ],
  station: [
    `An orbital station. Dock at the ring you're given.`,
    `A wheel station with pads on the hub.`,
    `The port is a station, so there's no weather and no view but stars.`,
    `Docking arms on the sunward side. Traffic control is strict about lanes.`,
    `A converted hulk, added to over the years. The pads don't match.`,
    `Spin gravity on the outer ring and none at the docks. Lash your cargo.`,
    `A station at a lane crossing. It's busy at every hour.`,
    `The station's lights are visible a long way out.`,
  ],
};
const P_LIFE = {
  terran: [`The towns are old and the markets sell bread and fruit.`, `People here keep gardens, and will show them to you.`, `Farms run right up to the landing field.`, `Half your crew will ask for shore leave.`, `There's fresh food at the pad stalls, and it's cheap.`, `The inn by the field has rooms and hot water.`],
  ocean: [`The fishing fleet goes out at dawn. Buy from the boats.`, `The towns drift, so ask for directions by the tide table.`, `Kelp, salt and pearls go out. Everything else comes in by ship.`, `Storm season shuts the pad for days at a time.`, `Everyone here can swim, and they'll ask whether you can.`, `Fish is cheap and good. Everything else costs more than it should.`],
  desert: [`The market opens at dusk and trades by lamplight.`, `Water is sold by the litre and the price is posted.`, `People keep indoors until evening.`, `Caravans come in from the deep desert twice a month.`, `Carry your own water to the pad.`, `Shade is rented by the hour in summer.`],
  ice: [`People live below ground and come up for ships.`, `Fur, fish and ice-wine are what they sell.`, `There's hot food at the tunnel mouth, and you'll want it.`, `The settlements are small and a long way apart.`, `They heat with reactor waste and are generous with it.`, `Conversations happen indoors here.`],
  volcanic: [`The mines run three shifts and the bars run four.`, `Ore goes out and food comes in.`, `People wear masks outdoors and take them off to argue.`, `The foundry never stops, and you get used to the noise.`, `Miners are paid weekly and the market fills on pay night.`, `Good metalwork is cheap at the source.`],
  gas: [`Everyone works the skimmers or serves those who do.`, `Fuel is the trade. It's cheap here and clean.`, `Station crews do long rotations and are glad of new faces.`, `There is one street, and it's a corridor.`, `Don't lean on the outer rail.`, `Children here are raised on tethers until they're ten.`],
  barren: [`It's a company settlement. The store and the bar are the same room.`, `Miners, mostly, on two-year contracts.`, `Air is metered. Visitors pay by the day.`, `There's little to see and they know it.`, `People are friendly, since new faces are rare.`, `Ore and ice are the exports. Everything else is shipped in.`],
  station: [`Everyone here is in transit or serves those who are.`, `Shops along the ring sell what ships run out of.`, `You can eat at any hour.`, `Station folk are born aboard and some never leave.`, `Cargo brokers work the docks. Agree a price before they touch a crate.`, `Berths are tight and sound carries.`],
};
const P_GOV = {
  fed: [
    `A Federation port. Customs meets every ship and the fees are fixed.`,
    `Federation rules apply: no arms, no Dreamleaf, papers in order.`,
    `The harbour office is efficient and opens on the hour.`,
    `Patrols keep the approach clear of pirates.`,
    `Expect a scan on arrival and a stamp on departure.`,
    `Standing with the Federation gets you better prices here.`,
    `Everything is priced, posted and receipted.`,
    `The customs house is Kessin-run. State your business first and it goes faster.`,
    `Half the pad crew are Kessin. Ask one a question and you get the office's answer.`,
  ],
  reb: [
    `A Colonial port. The militia runs the pad and somebody's aunt runs the market.`,
    `Colonial rules: no rifles or leaf past the militia, and pay what you owe.`,
    `The Speaker here is elected by a show of hands.`,
    `Prices are fair and there's no haggling over food.`,
    `They'll feed you before they ask your business.`,
    `Friends of the farms get better terms.`,
    `The militia is volunteers, and they shoot better than they look.`,
    `Mostly Mesket farm country. The pad is quiet until the day warms up.`,
    `Mesket clutch-families hold the land here, each on its own warm ground, and none of it is for sale.`,
  ],
  aur: [
    `An Aurelian port. Outsiders use one pad and one street.`,
    `The Court searches every ship for relics before it leaves.`,
    `Lamps are kept lit at the pad. Don't touch them.`,
    `A tithe is taken on everything you sell.`,
    `You'll be recorded on arrival: ship, crew and cargo.`,
    `Court officers have right of way on the field and everywhere else.`,
    `The good outfitters are closed to outsiders without a Writ.`,
    `A Sirren aerie city, built tall. Outsiders' pads are at the bottom and the Court is at the top.`,
    `The stewards are Sirren. They remember every ship that has called, and they will have an opinion of your paint.`,
  ],
  pir: [
    `A haven. There's no law, and no customs either.`,
    `The crews of the Rim winter here. Don't start anything on the pad.`,
    `Arms, leaf and relics are sold in the open.`,
    `The fence is behind the bar and pays half.`,
    `They water the fuel. Everyone knows, and it still gets you a jump.`,
    `If the crews don't know you, pay for things in advance.`,
    `The captains' Table settles disputes here, and you don't want it settling yours.`,
    `Rhask packs berth here together. Don't walk away from one quickly.`,
    `The yard is Tolm-run. They'll make an offer for your hull plating before they offer you fuel.`,
  ],
  none: [
    `A free port. The Harbour Guild takes its fee and asks nothing else.`,
    `No flag here. Ships of all three powers use the pads.`,
    `Prices change by the hour, so check the board.`,
    `The Guild's militia keeps order and hunts outlaws for pay.`,
    `Everything is negotiable but the pad fee.`,
    `Brokers will find you before you've shut the lock.`,
    `You can insure anything here, and should.`,
    `The guild-hall is Oolan, with flooded floors. Nothing there is decided quickly, and waiting gets you the better price.`,
    `Oolan brokers work this market. Watch the light in the helmet and you'll know a fair price.`,
  ],
};
const P_POP = {
  tiny: [`A few hundred people. They'll know you've landed.`, `One street, one bar, one outfitter.`, `Small enough that the harbourmaster is also the postmaster.`, `Hardly a town. Buy your spares before you come.`, `The whole settlement turns out for a ship.`],
  small: [`A few thousand people and one proper market.`, `A small town with what a ship needs and little more.`, `Big enough for a choice of bars.`, `The market has most things on a good week.`, `A working town. People are busy and civil.`],
  mid: [`A good-sized city with a full market.`, `Enough people that you won't be noticed.`, `Several districts, and the port is in the busiest.`, `You can find most goods here and a buyer for most cargo.`, `A city with trams from the pad.`],
  large: [`A big world, with millions of people and a market to match.`, `The port is a city by itself.`, `Traffic stacks up over the field at busy hours.`, `Whatever you carry, someone here wants it.`, `Crowded. Watch your purse on the concourse.`],
};
const P_TECH = {
  low: [`The workshop can patch a hull and not much else.`, `The outfitter's stock fits on a handcart. Buy your spares before you come.`, `Repairs are basic here: patch, refuel, lift.`, `Don't expect a shipyard.`, `What breaks here stays broken until the next port.`, `They can mend what you have. They can't sell you better.`],
  mid: [`The workshops are sound and the prices fair.`, `The outfitters stock solid, proven gear.`, `A good place for a refit.`, `The yard does honest work and takes its time.`, `Most outfits are in stock, though nothing rare.`, `The fitters know their trade.`],
  high: [`The yards here build the best hulls for a long way.`, `The outfitters carry everything, at a price.`, `If it's made anywhere, it's sold here.`, `Come here for the heavy outfits and the new marks.`, `The yard's waiting list is long and worth it.`, `Top-grade work. Bring money.`],
};
const P_CAPITAL = {
  fed: [`This is the Federation's capital. The Navy yard and every ministry are here.`, `The capital of the Federation. Standing counts for more here than anywhere.`, `The seat of the Federation, with the best yards in its space.`],
  reb: [`This is the Colonial capital, where the assembly meets.`, `The Colonies' capital. It's a farm town that grew.`, `The assembly sits here, and the militia's one real yard is by the field.`],
  aur: [`This is the Aurelian capital, seat of the Court.`, `The Court's own world. Outsiders see very little of it.`, `The capital of the Empire, where the oldest lamps are kept.`],
  _: [`This is the capital of these parts.`, `A capital. The best yard and market in the region are here.`],
};
const P_STATE = {
  plague: [`Grey fever here. They charge a quarantine fee at the pad.`, `The port is under quarantine. Medicine sells high and passengers pay to leave.`, `Fever flags are up. Don't stay longer than you must.`, `Plague world. The yards charge extra and the bars are shut.`],
  festival: [`It's festival week. Luxuries sell at a premium and nothing else gets done.`, `A festival is on, with the streets hung with lamps.`, `Festival. The market wants luxury goods and will pay.`, `They're celebrating. Prices for anything fine are up.`],
  blockade: [`Pirates have the port ringed. Everything sells dear to whoever gets in.`, `Blockaded. There's a bounty on the raiders.`, `Raiders are holding the approach. Come armed.`, `Under blockade. Prices are high and the pad is half empty.`],
  tribute: [`This world pays you tribute. You're greeted carefully.`, `They pay tribute to your ship, and they don't enjoy it.`, `A tributary of yours. The harbourmaster is civil and brief.`, `Your tribute comes from here daily, until they find the nerve to stop.`],
  closed: [`The port is closed to you. Fuel only.`, `You aren't welcome here. They'll sell fuel and nothing else.`, `Closed port, on account of your record with them.`, `No services for your registry.`],
  famine: [`Famine. Food and water fetch far more than usual.`, `They're short of food here. Bring any you have.`, `Hunger on this world. The market pays double for food.`, `Food is rationed, and a hold of it will sell at once.`],
  boom: [`A building boom. Industry is buying everything.`, `Cranes everywhere. Metal and equipment sell high.`, `They're building, and paying well for industrial goods.`, `Boom town. The market is short of everything with bolts in it.`],
  outbreak: [`An outbreak. Medical supplies are short.`, `Sickness in the town. Medicine sells high.`, `The clinics are full and asking ships for supplies.`, `There's illness here. Bring medical supplies if you have them.`],
  glut: [`A bumper harvest. Food is going cheap.`, `Too much food here and not enough ships. Load up.`, `The granaries are full and prices are low.`, `Food is cheap this season. Buy here and sell elsewhere.`],
  shortage: [`Fuel shortage. Reactor fuel is rationed.`, `They're short of reactor fuel and paying well for it.`, `Fuel is rationed at the pad. Bring your own.`, `Reactor fuel sells high here just now.`],
  black: [`There's a black market behind the harbour office.`, `Ask at the bar for goods that don't go through customs.`, `Arms, leaf and relics change hands here, quietly.`, `A back-room market deals in what the law forbids.`],
};
const P_EMPTY = [`Uninhabited. There's a fuel cache and a place to set down.`, `No one lives here. Surveyors have left their marks and nothing else.`, `No port and no people.`, `Someone tried to settle it once, and the foundations are still there.`, `Empty. As I live, it's the quietest place on the chart.`, `The chart gives it a number and nothing more.`, `Nothing here but the landing.`, `No services. Bring what you need.`];
const popKey = p => (p <= 5 ? 'tiny' : p <= 15 ? 'small' : p <= 45 ? 'mid' : 'large');
const techKey = t => (t <= 2 ? 'low' : t <= 4 ? 'mid' : 'high');

// ctx: { type, gov, tech, pop, capital, inhabited, state } — state is a P_STATE key or a list of them.
export function describePlanet(ctx, rng) {
  const c = ctx || {}, r = rng || Math.random, type = P_LAND[c.type] ? c.type : 'barren';
  const out = [pickOf(P_LAND[type], r)];
  if (c.inhabited === false) { out.push(pickOf(P_EMPTY, r)); return out.join(' '); }
  const gov = P_GOV[c.gov] ? c.gov : 'none';
  const parts = [['life', P_LIFE[type]], ['gov', c.capital ? (P_CAPITAL[gov] || P_CAPITAL._) : P_GOV[gov]]];
  if (has(c.pop)) parts.push(['pop', P_POP[popKey(+c.pop)]]);
  if (has(c.tech)) parts.push(['tech', P_TECH[techKey(+c.tech)]]);
  const states = [].concat(c.state || []).filter(s => P_STATE[s]);
  // a capital always says so; otherwise two of the four, in a drawn order
  const order = parts.map(p => [r(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  if (c.capital) { const i = order.findIndex(p => p[0] === 'gov'); order.unshift(order.splice(i, 1)[0]); }
  const take = states.length ? 1 : 2;
  for (const [, pool] of order.slice(0, take)) out.push(pickOf(pool, r));
  if (states.length) out.push(pickOf(P_STATE[states[0]], r));
  return out.join(' ');
}

// ============================================================================== shop blurbs: blurb(id)
// One plain line each: what it does and who buys it. Bay fittings have a line per mark.
const TURRET_BLURB = {
  blaster: ['A light blaster on a swivel mount. Cheap, fast-firing, and the first turret most captains fit.', 'The same gun with better tracking and more punch.', 'The best a blaster gets. Good against skiffs and anything quick.'],
  heavy: ['A heavy blaster turret. Slower to turn, and hits plating much harder.', 'More damage per shot. The standard turret on the middle lanes.', 'Breaks hulls that lighter guns only scorch. Traders with escorts fit these.'],
  flak: ['Throws a cloud of shot at close range. It shoots down missiles and discourages skiffs.', 'A denser cloud with more reach. Fit it if seekers are hurting you.', 'Clears the space round the ship of anything small.'],
  missile: ['Launches seekers that find their own target. Needs a lock first, and reloads in port.', 'A bigger rack and smarter seekers.', 'A full salvo cripples most ships. Reloads in port, so mind your count.'],
  ion: ['Strips shields quickly and does little to the hull. Pair it with a gun that does.', 'Takes down a frigate\'s shields in seconds. On a bare hull it knocks out engines or weapons.', 'For stripping capital shields. Hunters fit one and let the other bays finish the job.'],
  beam: ['A continuous beam. Nothing to dodge, so it hits whatever it points at.', 'More range and more heat. Good against fast ships that slip other guns.', 'The steadiest damage a bay can carry.'],
  plasma: ['A capital-grade turret. Slow to turn and very heavy.', 'More damage again. Best on a ship that fights broadside.', 'What dreadnoughts mount. It needs a big hull to be worth the bay.'],
  nova: ['The heaviest turret made. One bolt does the work of a broadside.', 'Fires faster, with the same weight of shot.', 'The top of the list. Sold only at the best yards.'],
};
const MODULE_BLURB = {
  cargo: ['A cargo pod in a bay: more hold, for traders short of space.', 'A larger pod. Worth it on any ship that hauls for a living.', 'The biggest pod a bay will take.'],
  fuel: ['An extra tank: one more jump before you need a pad.', 'Two more jumps. Explorers fit these first.', 'Four more jumps, with a scoop that tops up from the star as you cruise.'],
  boost: ['A small thruster pack for a little more speed.', 'More speed, and an afterburner for closing or getting away.', 'The fastest a bay can make you. Couriers and hunters buy it.'],
  shield: ['A shield booster, with a quicker recharge.', 'Stronger shields that recover between passes.', 'The heaviest bay shield. For ships that expect to be shot at for a while.'],
  scanner: ['A survey mast. Charting pays a little more.', 'Sees further and logs more. The cartographers pay for the difference.', 'A full survey suite. Explorers earn their living with it.'],
  repair: ['Extra plating, and drones that patch the hull in flight.', 'More armour and faster repairs.', 'The hull mends itself between fights. Expensive, and worth it far from a yard.'],
};
const BLURBS = {
  // hulls the player can buy
  wren: 'The shuttle everyone starts in. Small hold, light guns, cheap to run.',
  kestrel: 'A fast courier. It outruns most trouble and carries little.',
  mule: 'A slow freighter with a deep hold. The first ship a trader makes real money in.',
  falcon: 'A corvette: quick, well armed, and with hold enough to pay its way.',
  sentinel: 'A frigate. More guns and bays than anything smaller, and pirates keep clear of it.',
  bulwark: 'A heavy hauler with a very large hold behind thick plating.',
  aegis: 'A cruiser. It takes a raider\'s whole broadside and stays in the fight.',
  leviathan: 'The dreadnought, the largest hull there is. Past this there is only the Rift.',
  // everybody else's
  skiff: 'A pirate\'s first ship. Lightly armed, and flown in packs.',
  marauder: 'The common pirate hull. Slow and tough enough, and rarely alone.',
  corsair: 'Fast, well armed and flown by professionals. The reason convoys hire escorts.',
  reaver: 'A warship in pirate hands. Its captain sets the toll on a whole lane.',
  warlord: 'A pirate dreadnought, the flagship of a warlord or a king.',
  cutter: 'The Federation\'s patrol boat. Fast, and usually in pairs.',
  warden: 'A Federation heavy patrol ship, sent where a cutter isn\'t enough.',
  frigate: 'The Federation\'s ship of the line. Slow to arrive and hard to shift.',
  hauler: 'The ordinary merchant ship of the lanes, lightly armed.',
  freighter: 'A bulk freighter. A big, slow hold that raiders go for first.',
  liner: 'A passenger liner. Fast for her size, and nearly unarmed.',
  courier: 'Carries mail and small valuables, faster than anything else on the lanes.',
  wasp: 'An Aurelian interceptor. Very fast, and it hits harder than its size suggests.',
  dreadnought: 'The Empire\'s capital ship, the Matriarch. Turret batteries, and a tow line for the nest.',
  // the nations' warship lines (docs/FLEETS.md): light, line, heavy, capital
  fed_bastion: 'The Federation\'s capital ship. On its signal its whole line fires at once.',
  aur_lancer: 'An Aurelian line ship with ion and beam turrets. It disables a ship rather than destroying it.',
  aur_falconer: 'The Aurelian Shrike. It puts a tow line on a ship, holds its drive and draws it in.',
  reb_basker: 'A Colonial light ship. It holds its fire until it is close, then hits hard.',
  reb_stillwater: 'A Colonial line ship that sits cold and still and opens fire late and heavily.',
  reb_coldstone: 'A Colonial heavy, slow and well armoured, that waits for its target to come to it.',
  reb_sunwarden: 'The Colonies\' capital ship. It holds the warm side of a system, and opens with the heaviest volley afloat.',
  kes_worker: 'A small Kessin ship, flown in wings of three as a screen.',
  kes_soldier: 'A Kessin line ship that leads the wing. While it lives, the wing does not break.',
  kes_warden: 'The Kessin Broodtender. It carries six drones and launches them as it closes.',
  kes_queenguard: 'The Concord\'s capital ship. It launches its drones in waves, one wave every twenty seconds.',
  ool_drifter: 'An Oolan light ship, lightly plated behind a heavy shield. Its arcs shock anything that crowds it.',
  ool_lantern: 'An Oolan line ship whose arcs jump from one ship to the next.',
  ool_manowar: 'An Oolan heavy with a very long reach of arcs.',
  ool_siphon: 'The Tide\'s capital ship. Its field drains the shields of everything hostile near it.',
  rha_runner: 'The Rhask Courser: small, fast, and flown in packs of three.',
  rha_stalker: 'A Rhask line ship that leads a pack.',
  rha_rendfang: 'A Rhask heavy, built to keep up with its pack and hit hard at close range.',
  rha_alpha: 'The Ranges\' capital ship, the Pack-Lead. Fast for its size, and it calls its pack in once a fight.',
  tol_scuttler: 'A small Tolm ship, thickly plated, that goes wherever there is a wreck.',
  tol_pincer: 'A Tolm line ship that closes and cuts.',
  tol_hammershell: 'A Tolm heavy with a grapple. Within reach, it tears plate off its target.',
  tol_reefholder: 'The Holds\' capital ship, the most heavily plated hull in any navy. Its grapple can tear a fitting off a flagship.',
  // the seven titans
  titan_fed: 'The Federation\'s titan, eleven hundred long. Its broadsides fill a scope with missiles, and it carries its own patrol.',
  titan_aur: 'The Empire\'s titan, a nest that flies. Its beams tow ships home and moor them along its flanks.',
  titan_reb: 'The Colonies\' titan. It lies cold by a star for seasons, and wakes to fire one great gun.',
  titan_kes: 'The Concord\'s titan, with a whole brood aboard. It launches drones by the thousand.',
  titan_ool: 'The Tide\'s titan, risen from the deep water. Its pulse drains everything near it.',
  titan_rha: 'The Ranges\' titan. It carries a brood of packs and sends them all at one target.',
  titan_tol: 'The Holds\' titan: a station with a Tolm elder living at its heart. Its claws strip ships, and it eats wrecks.',
  raider: 'Built to cut a hauler out of a convoy and run with the cargo.',
  // weapons
  blaster: 'The basic gun. Light, cheap and quick to fire.',
  heavyblast: 'A heavier blaster. Slower, with more damage per shot.',
  ion: 'Strips shields fast and barely touches the hull. Fit it alongside another gun.',
  beam: 'A beam weapon. It can\'t be dodged, and it does steady damage.',
  missile: 'A seeker rack. Needs a lock, hits hard, and reloads in port.',
  plasma: 'A heavy plasma gun for larger hulls.',
  nova: 'The heaviest gun made. Only the largest hulls can carry it.',
  fedrail: 'Federation issue, sold only to captains it trusts. Long range and very accurate.',
  // defence
  shield1: 'A small shield capacitor. The first defence most captains buy.',
  shield2: 'A deflector array: a real shield for a small ship.',
  shield3: 'A warship-grade shield projector.',
  shield4: 'The strongest shield generator sold. Dreadnoughts carry two.',
  armor1: 'Plating that burns away to save the hull under it. Cheap.',
  armor2: 'Ceramic armour. Lighter than steel and tougher.',
  armor3: 'Very dense woven armour. Heavy and costly, and it stops most shots.',
  armor4: 'The best armour there is. Only capital yards fit it.',
  aurlat: 'An Aurelian lattice shield, sold only to captains the Court accepts. Strong, with a fast recharge.',
  regen: 'Shields recharge faster. It matters most in a long fight.',
  // engines
  thrust1: 'More thrust and a higher top speed.',
  turn1: 'Lets the ship turn faster. Useful for bringing fixed guns to bear.',
  afterburn: 'A short burst of speed for closing or escaping. It overheats if held.',
  // systems
  cargo1: 'Adds hold space inside the hull.',
  rebhold: 'A Colonial hidden hold. Extra space that a customs scan often misses.',
  tank1: 'One more jump of fuel.',
  scoop: 'Gathers fuel from the star while you cruise.',
  mapper: 'Shows neighbouring systems on the chart before you jump to them.',
  pod: 'An escape pod. The crew survives the loss of the ship, and the insurance costs less.',
  autodoc: 'Repair drones that mend the armour in flight.',
  bunks: 'Four passenger berths. Passengers pay by the trip.',
  boarding: 'Boarding pods. They let you plunder a disabled ship.',
  marines: 'A marine detachment. With boarding pods they can take a disabled ship as a prize.',
  scan1: 'Survey drones. A small gain on every system you chart.',
  scan2: 'A spectral array. The first serious survey instrument.',
  scan3: 'A deep-field observatory. Survey data sells for far more.',
  scan4: 'Maps the traces the Rift leaves in space. The best survey gear made.',
};
const REFIT_BLURB = {
  arms: 'The yard tunes every weapon aboard. A little more damage each level.',
  hull: 'Bracing and re-welding. More hull and shield each level.',
  holds: 'The hold is repacked to carry more. A little more cargo space each level.',
  sensors: 'Sensor calibration. Surveys pay more each level.',
  drive: 'Engine tuning. A little more speed, thrust and turning each level.',
};
const COMM_BLURB = {
  food: 'Grain, protein and tinned fruit. Cheap on farm worlds and dear in a famine.',
  indust: 'Tools, fittings and machine parts. Any world that is building wants them.',
  med: 'Medical supplies. Worth most where there is fever or an outbreak.',
  lux: 'Silk, spirits and fine goods. Rich worlds and festivals pay best.',
  metal: 'Ingots. Heavy, and wanted wherever anything is being made.',
  equip: 'Crated machinery. Farm worlds and new colonies buy it.',
  water: 'Purified water. Worth little, except on dry worlds and in a famine.',
  fuelc: 'Reactor fuel in shielded casks. It sells high in a shortage.',
  elec: 'Electronics. Light and valuable, so a small hold carries a lot of money.',
  arms: 'Rifles and sidearms. Contraband under the Federation and the Colonies. Black markets and havens buy them.',
  stims: 'Dreamleaf. Banned by all three powers and sold at every haven.',
  relics: 'Old Aurelian things. The Empire forbids taking them out, and foreign collectors pay well.',
};
const LEGACY_BLURB = {
  purse: 'You start each galaxy with more credits.',
  trade: 'Trade, jobs, bounties and surveys all pay more.',
  gunnery: 'Your weapons do more damage in every galaxy.',
  plating: 'More hull and shield on every ship you fly.',
  pathfind: 'Jumps use less fuel.',
  wingman: 'An escort is waiting for you in each new galaxy.',
  heirloom: 'Your best bay turret comes through the Rift with you.',
  drone: 'Systems two jumps round you are charted as you arrive.',
  letters: 'You begin each galaxy already Known to the three powers.',
  salvor: 'Surveys turn up derelicts and artifacts twice as often.',
  drift: 'Unlocks faster game speeds, and more is earned while you are away.',
};
// Ids are unique within a table but not across them (`arms` is a refit and a commodity, `hull` a
// refit): pass 'refit:arms', 'comm:arms' or 'legacy:trade' to say which. A bare id looks in hulls and
// outfits first, then commodities, refits, legacy.
const BLURB_NS = { ship: BLURBS, outfit: BLURBS, refit: REFIT_BLURB, comm: COMM_BLURB, legacy: LEGACY_BLURB };
export function blurb(id) {
  if (!has(id)) return '';
  id = String(id);
  const i = id.indexOf(':'), ns = i > 0 ? id.slice(0, i) : null, key = i > 0 ? id.slice(i + 1) : id;
  const m = /^(turret|bay)_([a-z]+)_([123])$/.exec(key);
  if (m) { const t = (m[1] === 'turret' ? TURRET_BLURB : MODULE_BLURB)[m[2]]; return t ? t[+m[3] - 1] : ''; }
  if (ns) return (BLURB_NS[ns] || {})[key] || '';
  return BLURBS[key] || COMM_BLURB[key] || REFIT_BLURB[key] || LEGACY_BLURB[key] || '';
}

// ======================================================================== the sim's combat chatter
// sim.js already asks for these: callout() calls line('call.' + key, ctx) and saga() calls
// line('saga.' + kind, params), each with its own plain text as the fallback. The field names below
// are the sim's (target, friend, lead, why, sys, port, from, sides, a, b, kills, epithet, gift, n,
// escapes, helped, won), and `gov` may arrive as a short name ("Federation"): derive() maps it.
// Callouts are speech without quote marks, short enough for a bubble; boss lines carry the speaker.
const unq = a => a.map(s => s.replace(/^"|"$/g, ''));
const T = K['combat.taunt'];
K['call.taunt'] = { by: ['arch', 'gov'],
  interceptor: unq(T.interceptor), brawler: unq(T.brawler), sniper: unq(T.sniper), capital: unq(T.capital), wolf: unq(T.leader),
  ace: unq(T.ace), coward: unq(T.coward), fanatic: unq(T.fanatic), raider: unq(T.raider), ambusher: unq(T.ambusher),
  gunner: [`Turrets out. We didn't want this.`, `Keep them off the hold.`, `All turrets, fire as they bear.`, `We're armed, so think again.`],
  feint: [`Careful, we're barely holding together.`, `One good hit would finish us.`, `You've got us outgunned, clearly.`, `Go easy, the reactor's already failing.`],
  duellist: [`Single combat. The rest of you stand off.`, `The large one is mine.`, `You and I. Leave the others out of it.`, `Colours up. I've come a long way for this.`],
  hunter: [`There's a price on you and I've come about it.`, `Nothing personal, it's a warrant.`, `Your bounty buys me a new drive.`, `They pay the same if you come quietly.`],
  nemesis: [`I told you I'd be back.`, `Remember me? I remember you.`, `You should've finished it last time.`, `I've had the ship mended since we met.`],
  boss: [`So they did send someone.`, `Deal with that ship.`, `Let's see what they're paying you for.`, `You've come a long way to lose.`],
  fed: [`Federation patrol. Weapons free.`, `Hostile identified. Engaging.`, `You were warned. Opening fire.`, `Patrol to all units, engage as briefed.`],
  reb: [`Militia coming in.`, `That's far enough.`, `Every boat that can fly, on them.`, `We asked first. Now we're shooting.`],
  aur: [`You. The large one. Face me.`, `The Court requires you gone.`, `I shall be brief.`, `Outsider. Turn and fight.`],
  pir: [`Cut your drive and we might leave you the hull.`, `That's a fine ship. We'll take it from here.`, `Hold still, this is a robbery.`, `Somebody's going home rich today.`],
  none: [`Harbour militia. You've outstayed your welcome.`, `We're paid by the engagement, so let's begin.`, `Contract says clear the lane, and you're in it.`, `Guns free. Keep it short.`],
  _: [`Guns hot. Going in.`, `Engaging.`, `You picked a bad lane.`, `Weapons free.`],
};
K['call.ambush'] = [`Now. Take them.`, `Surprise.`, `Out of the dust, all of you.`, `They flew right over us. Go.`, `Now, while their shields are still coming up.`, `Six hours in this fog. Go.`, `Spring it.`, `Lights on, guns on.`];
K['call.flank'] = [`Spread out. All guns on {target|the big one}.`, `Wide on both sides. Box {target|them} in.`, `Two high, two low. I want {target|that ship} stopped.`, `On me. We take {target|the flagship} together.`, `Round the back of {target|her}. Mind the turrets.`, `Split up and make {target|them} choose.`, `Go in pairs on {target|the lead ship}.`, `Left wing, go left. Your other left.`];
K['call.target'] = [`Target {target|the flagship}.`, `All guns on {target|the lead ship}.`, `{target|That one} first.`, `Leave the rest. {target|The big one}.`, `Switch to {target|the flagship}.`, `Everyone on {target|her}.`];
K['call.cover'] = [`Hold on, {friend|friend}. I've got him.`, `Coming across your stern, {friend|friend}. Don't shoot me.`, `{friend|Wingman}, break right. He's mine.`, `I see him. Keep flying.`, `Covering you.`, `Get clear, {friend|friend}. I'll keep him busy.`];
K['call.retire'] = [`I'm hit. Pulling back.`, `Too hot. Extending.`, `Shields gone. Give me a minute.`, `Falling back behind you.`, `Venting. I'm out of this pass.`, `Going wide to mend.`];
K['call.break'] = { by: 'why',
  leaderless: [`The boss is gone. Run.`, `Leader's down. Every ship for herself.`, `There's no one giving orders. I'm out.`, `That was the captain. We're done here.`],
  outnumbered: [`Too many of them. Break, break.`, `We were told one ship. I count more.`, `We're outgunned. Scatter.`, `This isn't the fight we were sold.`],
  _: [`Not worth dying for. I'm out.`, `Breaking off.`, `That's enough. Running.`, `I'm hit and I'm leaving.`, `Shields gone. I'm out.`, `Drive's all I've got left. Using it.`],
};
K['call.regroup'] = [`Shields are back. Going in again.`, `Mended enough. Coming round.`, `Form up, we're going back in.`, `We're not done. On me.`, `Back in the fight.`, `Right. Where were we.`];
K['call.leaderdown'] = [`{lead|The leader} is down. Form on me.`, `{lead|The boss} is gone. I've got the wing.`, `We've lost {lead|the leader}. Close up on me.`, `{lead|Lead} is out. My orders now.`, `That was {lead|the leader}. Stay together.`];
K['call.backup'] = [`Taking fire. Requesting support at this position.`, `Patrol under attack. Any unit, respond.`, `We need another hull out here.`, `Outgunned. Send whatever's fuelled.`, `Requesting assistance, urgent.`];
K['call.backuphere'] = [`Support on station. Engaging.`, `You called. Where do you want us?`, `Reinforcements in. Point us at something.`, `On scene. Weapons free.`, `Sorry we're late. We brought guns.`];
K['call.ram'] = [`Then we go together.`, `If I can't have the ship, you can't either.`, `Brace. I'm coming aboard the hard way.`, `No guns left. Still got a hull.`, `Guns are gone. Ramming.`];
K['call.feign'] = [`Fooled you.`, `Not as dead as we looked.`, `Drive's fine, as it happens.`, `Thanks for looking away.`, `That was acting. Now we're leaving.`];
K['call.surrender'] = [`We strike. Take the cargo, leave us the air.`, `Enough. Our colours are down.`, `Quarter. We ask quarter.`, `Hold your fire. We're done.`, `You win. Stop shooting.`];
K['call.noquarter'] = [`Then come and take it.`, `No quarter? Fine, none from us either.`, `So be it. Make them pay for every plate.`, `You'll wish you'd taken the cargo.`, `Then we fight till the reactor goes.`];
K['call.loot'] = [`Got the cargo. Running for home.`, `Hold's full. We're leaving.`, `That'll do. Away.`, `We've got what we came for.`, `Loaded. Somebody cover me.`];
K['call.dumped'] = [`Take it. Just take it and go.`, `Cargo's yours. Leave us the ship.`, `There, that's all of it.`, `Jettisoned. Now let us be.`, `It's in the pods. Stop shooting.`];
K['call.respond'] = [`Mayday received. On our way.`, `We hear you. Hold on.`, `Patrol responding. Keep your shields up.`, `Coming to you. Don't do anything brave.`, `Distress acknowledged. Two minutes.`];
K['call.boss1'] = [`{name|The flagship}: "Deal with them."`, `{name|The flagship}: "So they did send someone."`, `{name|The flagship}: "See to that ship. I'm busy."`, `{name|The flagship}: "Escorts forward. Keep them off me."`];
K['call.boss2'] = [`{name|The flagship}: "Enough. I'll do it myself."`, `{name|The flagship}: "All hands to stations. Take us in."`, `{name|The flagship}: "Better than the last one they sent."`, `{name|The flagship}: "That's enough standing off."`];
K['call.boss3'] = [`{name|The flagship}: "All power to the guns. If we go, they come too."`, `{name|The flagship}: "I'm not striking. Put that in your report."`, `{name|The flagship}: "Keep firing till the hull's gone."`, `{name|The flagship}: "You won't live to collect."`];
K['call.nemesis'] = [
  `{name|An old enemy}: "Remember me? I brought friends."`,
  `{name|An old enemy}: "You left me alive. I've had the ship mended since."`,
  `{name|An old enemy}: "It took me a season to find you."`,
  `{name|An old enemy}: "I owe you for a hull and two crew."`,
];
K['call.hunter'] = [
  `There's a price on you. {govShort|Somebody} posted it.`,
  `Bounty work for {govShort|a client}. Cut your drive.`,
  `{govShort|Somebody} wants you brought in, and they're paying well.`,
  `I've a warrant from {govShort|a client} with your registry on it.`,
];
K['call.cavalry'] = [
  `{govAdj|Friendly} patrol to the {ship|flagship}: hold on, we're coming in.`,
  `{govAdj|Friendly} patrol. Sorry for the delay. Engaging.`,
  `This is the {govAdj|local} patrol. Stay alive another minute.`,
  `{govAdj|Friendly} units inbound.`,
  `{govAdj|Friendly} patrol here. We heard you were in trouble.`,
];
K['call.stray'] = [`Watch your fire. That one hit us.`, `That shot hit us. Explain yourself.`, `Whose side are you on?`, `You hit the wrong ship.`, `We weren't in this. We are now.`];
// The flagship's own bridge.
K['call.breakoff'] = [`Shields are gone. Breaking off to recharge.`, `Opening the range until the screens are back.`, `Standing off. The screens need a minute.`, `Enough for one pass. Pulling out.`, `Hull's taking it. Breaking off.`];
K['call.reengage'] = [`Shields up. Taking her back in.`, `Screens are back. Coming about.`, `Mended enough. Going in again.`, `Recharged. Where were they?`, `Emergency power to the shields. Back in.`];
K['call.thanks'] = [`We owe you our lives.`, `Thank you. We won't forget it.`, `You came. Thank you.`, `My owners will hear about this.`, `There's a drink waiting for you at any port I'm in.`, `That was well done. Thank you.`];
K['call.friend'] = [
  `{name|An old acquaintance}: "It's you! I never forgot what you did. I've word for you, free."`,
  `{name|An old acquaintance}: "I've been carrying something for you since that day."`,
  `{name|An old acquaintance}: "The ship that saved us. Hold up, I owe you."`,
  `{name|An old acquaintance}: "Still flying, both of us. Here, with my thanks."`,
];
K['call.scavenge'] = [`No one wants this one? Then she's salvage.`, `Finders keepers.`, `Don't mind me, I'm only tidying up.`, `She was only going to drift.`];
K['call.honour'] = [`Single combat. Keep your escorts out of it.`, `The two of us only. Tell your escorts to stand off.`, `To struck colours, and no other ship fires.`, `Escorts hold. This is between flagships.`];
K['call.escortkill'] = [`{name|Escort}: splash one.`, `{name|Escort}: target destroyed.`, `{name|Escort}: got him.`, `{name|Escort}: that's one down.`, `{name|Escort}: one less. Next.`, `{name|Escort}: that's today's pay earned.`];
K['call.relief'] = [`Supplies coming in.`, `Relief ship, inbound. Clear a pad.`, `We made it. The hold's full.`, `Cargo for the port, late but whole.`, `Relief cargo for the port. Where do you want it?`];

K['saga.nemesis-born'] = [
  `{name|A raider} got away from us in {sys|this system}, damaged.`,
  `{name|One of them} ran from {sys|the system} with half a ship. We may see her again.`,
  `We let {name|a raider} limp out of {sys|the system}, and I've noted the name.`,
];
K['saga.nemesis-return'] = [
  `{name|An old enemy} came back for us in {sys|this system} with friends.`,
  `{name|An old enemy} again, in {sys|this system}, with a mended ship and help.`,
  `The ship we let go, {name|an old enemy}, found us in {sys|this system}.`,
];
K['saga.nemesis-dead'] = [
  `{name|The old enemy} is destroyed, in {sys|this system}, and that's finished.`,
  `We ended it with {name|our old enemy} in {sys|this system}.`,
  `{name|The old enemy} won't be back. I've crossed the name out.`,
];
K['saga.nemesis-kill'] = [
  `{name|An old enemy} finished it. The {ship|ship} was lost in {sys|this system}.`,
  `{name|The one who got away} sank the {ship|ship} in {sys|this system}.`,
  `We lost the {ship|ship} to {name|an old enemy} in {sys|this system}.`,
];
K['saga.loot-intercepted'] = [
  `Caught a raider running with a merchant's cargo in {sys|this system} and brought it back.`,
  `A raider had a merchant's freight and a head start. We caught her in {sys|the system}.`,
  `Stolen cargo recovered in {sys|this system} and returned.`,
];
K['saga.raid-escaped'] = [
  `Raiders got clear of {sys|the system} with a merchant's cargo. {port|A port} will go short.`,
  `A raider made the jump point with a full hold. {port|A port nearby} is waiting on that freight.`,
  `We were too slow in {sys|this system}. The raiders took the cargo meant for {port|the port}.`,
];
K['saga.merchant-saved'] = [
  `Saved the {name|merchant} from pirates in {sys|this system}. Her master asked our name.`,
  `The {name|merchant} is safe. We drove off the raiders in {sys|the system}.`,
  `Pulled the {name|merchant} out of a bad fight in {sys|this system}.`,
];
K['saga.friend-returns'] = [
  `Met the {name|ship we saved} again in {sys|this system}. Her master brought {gift|a gift}.`,
  `The {name|ship we saved} crossed our track and paid the debt with {gift|a gift}.`,
  `The {name|ship we saved} found us in {sys|the system} with {gift|something for us}.`,
];
K['saga.relief'] = [
  `The freighter we saved reached {port|port}. The {event|shortage} there is easing.`,
  `{port|The port} got its cargo, in a hold we kept whole. The {event|trouble} is lifting.`,
  `Word from {port|the port}: the relief ship landed and the {event|shortage} is over.`,
];
K['saga.border-falls'] = [
  `{govAdj|Foreign} raiders drove the {from|local} patrol out of {sys|the system} and hold it now.`,
  `{sys|The system} has changed hands. The {from|old} patrol is gone and {govAdj|foreign} ships are on the lanes.`,
  `The {from|local} patrol lost {sys|the system} today, and its ports are rationing.`,
];
K['saga.border-retaken'] = { by: 'helped',
  true: [`{sys|The system} is back in {from|its owners'} hands, and our guns were in the line.`, `We helped take {sys|the system} back. The {from|returning} patrol flashed its lights at us.`],
  _: [`{sys|The system} is back in {from|its owners'} hands.`, `The {from|old} patrol has retaken {sys|the system}.`, `{sys|The system} has changed hands again. I've stopped inking the border and started pencilling it.`],
};
K['saga.bounty-hunter'] = [
  `{name|A hunter} came looking for us in {sys|this system}. {govShort|Somebody} has put a price on the ship.`,
  `We're worth money to {govShort|someone}. {name|A hunter} came to {sys|this system} to collect.`,
  `A professional, {name|unnamed}, found us in {sys|this system}. We're on a list now.`,
];
K['saga.hunter-dead'] = [
  `{name|The hunter} will collect no bounty. It ended in {sys|this system}.`,
  `{name|The hunter} is dead in {sys|this system}. The price on us still stands.`,
  `We destroyed {name|the hunter} who came for us.`,
];
K['saga.three-way'] = [
  `A three-cornered fight in {sys|this system}: {sides|everyone at once}.`,
  `Everybody shot at everybody in {sys|this system}: {sides|three sides and no friends}.`,
  `{sys|This system} had three sides today, and we were one of them.`,
];
K['saga.ally-joins'] = [
  `{name|A stranger} came into our fight in {sys|this system}, on our side, unasked.`,
  `Help we hadn't called for: {name|a passing ship} took our part in {sys|this system}.`,
  `{name|Somebody} decided our fight was theirs, and we were glad of it.`,
];
K['saga.escort-ace'] = [
  `The {name|escort} made {kills|five} kills. The crews call her captain {epithet|an ace}.`,
  `{kills|Five} kills for the {name|escort}. Her captain is "{epithet|the ace}" now, and will want more pay.`,
  `The {name|escort} has a name in the fleet. Her captain is {epithet|an ace}, by count of {kills|kills}.`,
];
K['saga.last-stand'] = [
  `Beaten to the bone in {sys|this system}, and then the {govAdj|local} patrol jumped in.`,
  `We had written the last entry. Then the {govAdj|local} patrol arrived and I crossed it out.`,
  `Saved at the end, in {sys|this system}, by a patrol that owed us nothing.`,
];
K['saga.boss-phase'] = [
  `{name|The flagship} came on in person.`,
  `{name|Their leader} stopped giving orders and started shooting.`,
  `{name|The flagship} left her escorts and came straight for us.`,
];
K['saga.surrender'] = [
  `{name|A pirate} struck to us in {sys|this system}. We took the cargo and let them go.`,
  `{name|A raider} asked quarter in {sys|this system} and got it.`,
  `We accepted a surrender from {name|a raider} in {sys|this system}. The cargo is ours and the ship is still theirs.`,
];
K['saga.feint'] = [
  `{name|A raider} played dead in {sys|this system} and very nearly got away with it.`,
  `{name|A raider} went dark and drifted, then lit the drive when we looked away.`,
  `We were nearly fooled in {sys|this system}. {name|A raider} shut everything down and waited for us to pass.`,
];
K['saga.rammed'] = [
  `{name|A raider} tried to take us with them and failed.`,
  `{name|A raider} came straight at us with nothing left but hull. Imber is counting what it cost.`,
  `Rammed, or very nearly. {name|The raider} is gone and so is our paint on that side.`,
];
K['saga.ambush'] = [
  `Jumped at the {sys|system} jump point by pirates lying in wait, and came through it.`,
  `An ambush in {sys|this system}: drives cold, lights out, guns warm. We got out of it.`,
  `They were waiting at the jump point in {sys|this system}, and we fought clear.`,
];
K['saga.hulk-rescue'] = [
  `Took the crew off a gutted {name|ship} in {sys|this system} before the hulk broke up.`,
  `A dead {name|ship}, a live crew, and about four minutes to get them off. We managed all of them.`,
  `Survivors lifted from a wreck in {sys|this system}. Joss hasn't stopped feeding them.`,
];
K['saga.scavenger'] = [
  `A scavenger stripped a hulk in {sys|this system} while the guns were still warm.`,
  `Somebody was picking over the wreckage in {sys|this system} before the fight had ended.`,
  `The scavengers reached the wreck in {sys|this system} before the insurers did.`,
];
K['saga.stray-feud'] = [
  `A stray shot set {a|one ship} and {b|another} at each other in {sys|this system}.`,
  `{a|One ship} hit {b|another} by mistake, and neither would let it go.`,
  `Two ships with no quarrel found one in {sys|this system}: {a|one} and {b|the other}, over a stray shot.`,
];
K['saga.patrol-rescue'] = [
  `{govAdj|Militia} guns answered a merchant's mayday in {sys|this system}.`,
  `The {govAdj|local} patrol came when a hauler called, in {sys|this system}.`,
  `A merchant called for help and the {govAdj|local} patrol turned up in time, and I've noted the date.`,
];
K['saga.gauntlet'] = [
  `Ran from a pirate pack in {sys|this system} with the guns firing astern, and made {port|safety}.`,
  `A long chase to {port|safety}, with raiders behind us the whole way.`,
  `We ran the gauntlet in {sys|this system} and came out at {port|the far end} with most of the ship.`,
];
K['saga.duel-honour'] = { by: 'won',
  true: [`Single combat with {name|the rival}, escorts standing off. The other colours came down.`, `A duel of honour with {name|the rival}, flagship to flagship. We won it cleanly.`],
  false: [`Single combat with {name|the rival}, escorts standing off. Ours came down.`, `A duel of honour with {name|the rival}, flagship to flagship. We lost it fairly.`],
  _: [`Single combat with {name|the rival}, the escorts standing off on both sides.`, `Flagship against flagship, with {name|the rival}, and no other ship firing.`, `A duel with {name|the rival}, one ship each.`],
};
K['reply.surrender.board'] = [
  `Boarded her after she struck and took the ship as a prize.`,
  `We sent a boarding party across in place of an answer, and she's ours.`,
  `She struck and we boarded. A prize crew has her now, bound for {planet|the nearest port}.`,
  `Boarded in {system|this system} after the surrender. Her crew went off in their boats.`,
];

// ======================================================================================= the story
export const STORY_ARCS = [
  { name: 'The Warlord\'s Hand', trait: 'settled',
    premise: 'A Federation intelligence officer wants a pirate warlord removed from the edge of the chart. The warlord thinks he is holding a door shut.',
    acts: [
    { title: 'A Quiet Package', kind: 'cargo', client: 'Commander Ysolde Marr',
      blurb: 'A sealed crate for a Federation intelligence officer, to be carried unopened. It is warm to the touch.',
      offer: `Commander Marr has the corner booth, on the side you can't see from the door. Civilian coat, Navy collar under it. "So. Sit there. I need one crate taken to {planet|a port up the lane}, on a ship no one watches. Yours." She pushes a manifest over. "It says machine parts. It always says machine parts." The crate is in the back room, lashed with her own straps, and warm under your hand.`,
      accept: `Marr: "Good. Keep it lashed and keep your engineer away from it. I want those straps back at the other end."`,
      decline: `Marr: "Then I'll ask at the next booth. The crate goes this week, with you or without."`,
      beats: [
        `The crate is lashed in the hold and still warm. Imber has moved his bunk to the far end of the ship.`,
        `The crate weighs four kilos more than it did at loading, and nothing has been added. Both figures are in the book.`,
        `A Federation cutter paced us for an hour without hailing, then left.`,
      ],
      done: `A lieutenant signs for the crate without looking at it. Marr is on the pad ahead of you, counting her straps. "Machine parts," she says. "It's a lamp, an old one. It's never been lit and it's never gone out, and that's all I'll tell you." She coils the last strap. "There's more work. A patrol captain called Voss has been selling things that aren't his."`,
      recap: `You carried a warm crate for Commander Marr of Naval Intelligence, and did not open it.` },
    { title: 'The Man Who Knew', kind: 'bounty', boss: 'Captain Harlan Voss', client: 'Commander Ysolde Marr',
      blurb: 'Captain Harlan Voss sold the Navy\'s patrol routes to the Rim. Marr wants him stopped before he sells the rest.',
      offer: `Marr has a thin file with a Navy portrait clipped to it. "Voss. Twenty years a patrol captain. He sold the Rim our patrol routes, and then a chart of what's past the Rim." She shuts the file. "He's at {system|a system the patrols avoid}, in a corsair. A pirate killed the officer who recruited me, so I've no time for officers who sell to them. Bring me his colours."`,
      accept: `Marr: "He was a good officer. Don't let that slow you down."`,
      decline: `Marr: "Then he sells another chart while you think. I'll be in this booth, and I don't wait long."`,
      beats: [
        `Voss's old patrol routes are still in the Navy almanac. Every one bends away from the same empty patch of chart.`,
        `A hauler we passed says Voss pays his crew in Federation back-pay, to the credit, and on time.`,
      ],
      taunt: `"Oh, grand, she sent a ship. Listen, did Marr tell you what's in that crate? Ask her what she wants opened."`,
      phases: [
        `"Twenty years I kept these lanes. Listen, I know every turn you're about to make."`,
        `"I sold routes, yes. Empty ones. No one was meant to fly them, that was the point of selling them."`,
        `"Finish it, then. Somebody feed the cat, she's in the aft locker."`,
      ],
      done: `Voss's corsair breaks up, and the scanner finds a Navy strongbox in the wreck. Inside is one chart of the Rim, and past the Rim a line marked DOOR in a patrol captain's neat hand. There is also a cat, alive, in a sealed locker, and Imber takes charge of it. Marr pays in full. "He was half right," she says. "He usually was. I'll want that chart."`,
      recap: `You hunted down Harlan Voss, who sold the Navy's routes to keep ships away from something he called the door.` },
    { title: 'Ghost Signal', kind: 'pass', client: 'Commander Ysolde Marr',
      blurb: 'Kael Vask\'s own navigator wants out, and knows where the Warlord really sits. Get the defector to Marr\'s people alive.',
      offer: `The passenger is very young, with ink on both cuffs. Marr stands behind the chair. "This is Wick. Wick plotted courses for Vask and wants to stop." Wick, hoarse, to the table: "There's no throne-world. See, he sits at the last star with his guns pointed outward." Marr: "Take Wick to {planet|my people}. No hard turns, and no one on your ship asks questions."`,
      accept: `Marr: "Good. Wick eats little and apologises a lot. You'll manage."`,
      decline: `Marr: "Wick won't last a week on this pad without a ship. That's a fact, and I'm leaving it with you."`,
      beats: [
        `Wick hasn't left the chart room. Our Rim charts now have corrections in pencil, each one initialled with an apology.`,
        `Wick, at supper: "He never raided for money. He hit whatever sailed toward the edge. We thought it was greed, and it was a fence."`,
        `Two skiffs shadowed us from the jump point and turned back. Wick: "They aren't allowed past the third beacon. Dagny sees to that."`,
      ],
      done: `Marr's people take Wick down a corridor. Wick turns at the door. "He told us every captain who goes through puts the lights out behind them. I plotted for him four years and never caught him in a lie. I'm sorry about your charts." Marr hands you the fee. "Superstition," she says, and counts it twice, which she has never done.`,
      recap: `You carried Vask's navigator to safety. The Warlord, it seems, guards the edge of the chart, facing outward.` },
    { title: 'The Warlord\'s Hand', kind: 'bounty', boss: 'Warlord Kael Vask', client: 'Commander Ysolde Marr',
      blurb: 'Kael Vask holds the edge of the chart from a dreadnought. Marr wants the way opened. End him.',
      offer: `Marr has ordered two drinks, which she has never done. "Vask. A dreadnought at {system|the last star on anybody's chart}. The Navy can't be seen to do it, and my admiral wants it done before he retires." She turns her glass. "Vask thinks he's holding a door shut. I think doors are for going through. I've read every old chart there is, and I'd like to see what's behind this one."`,
      accept: `Marr: "Come back and tell me what he says at the end. I'll have a drink waiting."`,
      decline: `Marr: "Then get a bigger ship and come back. He's sat there thirty years and he'll keep another month."`,
      beats: [
        `The last charted star. Beyond it the scanner shows nothing at all.`,
        `Wreckage along the whole approach, decades of it: survey ships, a liner, two Navy cutters. Every one was outbound.`,
      ],
      taunt: `"Another one of hers. Look, thirty years I've sat on this door and no one's said thank you. Turn round."`,
      phases: [
        `"I've sunk forty ships on this spot. Not one of them came here to rob me."`,
        `"Right then. I'll do it myself. Dagny, mind the hives."`,
        `"So it's you who goes through. Look, whatever you take with you, take something good."`,
      ],
      done: `The dreadnought dies slowly with her guns still pointed outward. Past the wreck, where the chart ends, something has opened. Marr is at the bar when you land, with two drinks. You tell her what he said. She says nothing for a while. "Go through. Somebody ought to see it, and I've a galaxy to mind here." She leaves her drink half full.`,
      recap: `You killed Kael Vask at the edge of the chart, and the Rift opened behind him.` },
  ] },

  { name: 'The Long Armistice', trait: 'war',
    premise: 'A tired clerk and a stubborn envoy try to end a war that nobody can find the beginning of. An admiral believes the war is holding the sky up.',
    acts: [
    { title: 'Sealed Orders', kind: 'cargo', rush: true, client: 'Ansel Dray',
      blurb: 'A ceasefire offer in a diplomatic pouch, to reach the other side before the next offensive. The clock is real.',
      offer: `The clerk has ink on both hands and a flask of his own tea. "Don't call me sir, I'm Envoy Corrow's secretary. Dray. This pouch holds ceasefire terms. The offensive starts in days and the terms have to reach {planet|the far side} first." He holds it out by one corner. "This is my twelfth conference. Well. No one will look twice at a ship like yours, which is why I'm asking."`,
      accept: `Dray: "Thank you. I get sick on jumps, so I'll not come. I've drafted eleven of these, and this is the first one I... well. Go quickly."`,
      decline: `Dray: "No, quite right. It's only a war. I'll find someone, I usually... well."`,
      beats: [
        `Both sides' patrols waved us through unsearched. A peace offer isn't worth stealing, it seems.`,
        `Passed a troop convoy forming up with its running lights dimmed. I counted the transports up to forty and stopped.`,
        `Dray's covering note is in the pouch pocket: "If this arrives late, please return it unopened. I'd like to keep one that might have worked."`,
      ],
      done: `An officer breaks the seal, reads it, and reads it again. "They mean it," he says, and stands the offensive down for ten days. Dray's reply comes by courier: "Thank you. I knocked on the desk when I heard, for luck. The envoy sails to sign. I'm sorry to say somebody has been paid to see she never arrives. I have the payment order here."`,
      recap: `You ran a ceasefire offer across the lines ahead of an offensive, and it was accepted.` },
    { title: 'The Envoy\'s Shadow', kind: 'bounty', boss: 'Dace Orrin', hull: 'raider', client: 'Ansel Dray',
      blurb: 'A privateer named Dace Orrin has been paid to see that the envoy never arrives. Find him first.',
      offer: `Dray has brought his own tea again and pours you some. "Dace Orrin. A privateer, licensed by both sides at different times. He's waiting on the envoy's route at {system|a quiet system}." He unfolds a payment order. "This is what he was paid. The account carries both treasuries' seals. I've checked it three times, and it can't be so, and there it... well."`,
      accept: `Dray: "Please be thorough. He's never left a job half done, and the envoy is on that route."`,
      decline: `Dray: "Then she sails into him. I'll start drafting the thirteenth offer."`,
      beats: [
        `Orrin's letters of marque are on file with both navies. Both list him as "reliable".`,
        `A militia boat says Orrin has been buying nebula charts. He doesn't mean to meet the envoy in the open.`,
      ],
      taunt: `"A PEACE COURIER WITH GUNS! Both navies pay me, citizen, and I can't, ha, I can't remember which asked first!"`,
      phases: [
        `"Nothing personal! I've fought for both sides and never minded which!"`,
        `"Don't you pity me! I've forty crew and they eat every day off this!"`,
        `"Clear skies, citizen. Ha. Pay my crew out of the second account."`,
      ],
      done: `Orrin's raider comes apart and his strongbox floats clear. The payment order inside matches Dray's: one account, two seals. Dray takes off his spectacles. "Then somebody in both navies wants the war. Or somebody is in both navies." He knocks twice on the table and doesn't apologise for it. "The envoy's liner is two days overdue. She went into the nebula."`,
      recap: `You destroyed the privateer Dace Orrin, hired through an account that somehow belonged to both sides.` },
    { title: 'The Missing Envoy', kind: 'rescue', wreck: 'envoy\'s liner', client: 'Ansel Dray',
      blurb: 'The envoy\'s liner went dark inside a nebula. Find the wreck, take off the survivors, bring them home.',
      offer: `Dray hasn't slept, and has jogged a lap of the pad to stay awake. "Her liner went into the nebula at {system|the murk} and hasn't come out. If Envoy Corrow's alive, the peace is alive." He gives you the last position in a clerk's hand that has started to shake. "She has the only signed copy. She also has my umbrella, which doesn't... well. Please."`,
      accept: `Dray: "Bring her back. If you can't, bring the treaty. If you can't do that, don't tell me straight away."`,
      decline: `Dray: "I understand. Well. I'll ask along the pad."`,
      beats: [
        `Into the nebula. The scanner sees forty metres. Imber is steering by the sound of dust on the hull.`,
        `Wreckage: liner plating, cut clean. Brisk looked at the edges for a long time. "Those aren't pirate guns. Those are frigate guns."`,
        `A faint beacon on the diplomatic band, sending the first clause of a treaty over and over.`,
      ],
      done: `Envoy Corrow comes aboard last, with a document case and an umbrella, blowing on her hands. "Our own escort did it. Federation frigates. ... And I went to the archives to date the first battle of this war. Both navies have one, and they're eleven years apart. I mean, one of them's a lie, or the war never started at all. Ha! Is there tea?"`,
      recap: `You pulled Envoy Corrow out of the nebula. Her own escort sank her liner, and she cannot find where the war began.` },
    { title: 'The Admiral Without a Flag', kind: 'bounty', boss: 'Admiral Sera Quill', hull: 'frigate', client: 'Envoy Lisbet Corrow',
      blurb: 'Admiral Sera Quill has struck her flag, kept her frigates, and means the war to go on. Stop her, and the treaty can be signed.',
      offer: `The envoy pours the tea herself and sends her cup back for a clean one. Dray is asleep in the corner. "Sera Quill. Admiral. She sank my liner, and she's at {system|the worst system on the border} waiting for the signing fleet. ... We shared a bunk on the Steadfast forty years ago. She sent me one line: 'You don't know what the war is holding up.' I'd like her stopped before I start believing her."`,
      accept: `Corrow: "The signing's in ten days. On my mother, citizen, I never thought I'd send a ship after her."`,
      decline: `Corrow: "Then we sign under her guns and find out who's right. ... I'd hoped not to run that experiment."`,
      beats: [
        `Quill's squadron is broadcasting on the fleet band. No demands, only each navy's date for the first battle, alternating.`,
        `Navy ships we pass won't speak of her. One signalled by lamp, unofficially: "She was the best of us. Be quick."`,
      ],
      taunt: `"Ah, skipper. Two start dates for one war, eleven years apart. Eleven! This galaxy arrived at war and I'm keeping the roof on."`,
      phases: [
        `"I fly no flag. A flag's a side, and I'm on the war's side."`,
        `"Sorry, hiccups, I get them when it's going well. Broadside, please, all of it."`,
        `"Sign it, then. I wanted to stop two years ago. Tell Lisbet her handwriting's still awful."`,
      ],
      done: `The treaty is signed on a table bolted to a hangar deck, with Dray's pen. Nothing falls down. The fleets stand to their moorings and the stars keep their places. Corrow watches from the rail, humming. "She was wrong," she says. ... "Or it hasn't happened yet. I'd like a medal for this, I mean it. Any medal." Out past the border, the Rift has opened.`,
      recap: `You stopped Admiral Quill, the armistice was signed, and the sky stayed up. So far.` },
  ] },

  { name: 'The Quiet Fever', trait: 'plague',
    premise: 'A doctor who counts the dead follows the grey fever to its source: a jar in an Aurelian reliquary, older than the galaxy it is killing.',
    acts: [
    { title: 'Patient Zero', kind: 'pass', client: 'Dr. Imre Solenne',
      blurb: 'Dr. Imre Solenne thinks the grey fever was let loose, not born. Carry her to the first world it took.',
      offer: `The doctor is eating dried apricots with one hand and writing with the other. "Solenne. I count the dead for the quarantine board, and I'm the best they've got, eh? Don't interrupt." She turns her notebook round to show a curve, climbing. "A natural fever stumbles. This one keeps time. I want to see where it began, at {planet|the first world}, and no liner will land there. You will. Apricot?"`,
      accept: `Solenne: "Good. I need a cabin and a table, and I'm not to be asked how I am."`,
      decline: `Solenne: "Sensible. Everyone's been sensible, eh? That's how it got this far."`,
      beats: [
        `Dr. Solenne has turned the mess into a records office. Joss is filing for her and says he likes it.`,
        `Solenne, over the charts: "It crossed the thin lanes faster than the mail. Something carried it on a schedule."`,
        `A quarantine cutter challenged us and backed off when Solenne gave her name. She says they're afraid of her figures.`,
      ],
      done: `The port doctor walks her to a sealed hangar. Inside is a Wren shuttle, grey with dust. Solenne tells you afterwards, quickly and low: "Patient zero. A pilot, alone, with no port of origin in the log, dead in a week. The shuttle landed before the fever existed anywhere, eh? It brought it. I've written to everyone I know and none of them believes me yet."`,
      recap: `You carried Dr. Solenne to the fever's first world. Its first patient arrived alone, in a Wren, from nowhere.` },
    { title: 'The Fever Ship', kind: 'bounty', boss: 'Mother Ash', hull: 'raider', client: 'Dr. Imre Solenne',
      blurb: 'A raider called Mother Ash sells false cures from a stolen hospital ship. Solenne wants the trade ended and the ledger kept.',
      offer: `Solenne sets a vial on the bar and the bartender moves away from it. "Coloured water, at a month's wages. A woman called Mother Ash sells it from a stolen hospital ship at {system|the outer lanes}, and people sell their boats to buy it." She pockets the vial. "I want her ledger. Somebody told her a fever was coming before there was one, because she'd stocked up."`,
      accept: `Solenne: "Sink her if you must, but bring me the books. I can't count from a wreck."`,
      decline: `Solenne: "Then she sells another thousand vials and I add them to my curve."`,
      beats: [
        `Mother Ash's ship still flies the red cross. Every port she called at says she arrived a week before the fever did.`,
        `We bought one of her vials at a way-station as evidence. Imber tested it: water, salt and blue dye.`,
      ],
      taunt: `"Kid! What's that drive, it's loud! Half of mine get better, you know. Half of the doctor's get better too."`,
      phases: [
        `"I sell comfort. It's the one thing out here that isn't rationed."`,
        `"I was told it was coming. A gentleman with gold on his cuffs sold me the bottles."`,
        `"Keys, ledger, flower book. Well, there it is. Somebody press me a flower."`,
      ],
      done: `The ledger comes out of the wreck in a medical cooler, with a book of pressed flowers under it. Solenne reads standing up. "Forty thousand empty vials, bought before the first case and paid for in Aurelian gold." She shuts it. "And there's real serum, two freighters of it, for sale. Somebody had a cure ready before there was a disease. I'd call that a confession, eh?"`,
      recap: `You ended Mother Ash's trade in false cures. Her ledger shows she was warned of the fever before it began.` },
    { title: 'The Cure Fleet', kind: 'convoy', client: 'Dr. Imre Solenne',
      blurb: 'Two freighters of real serum, and every raider between here and the plague worlds knows what it is worth. Bring them through.',
      offer: `Solenne has signed something and doesn't like it. "The board's bought the serum. Two freighters, at a price I'm ashamed of." She hands you the convoy order. "The seller gave no name. The seals on the crates have been scraped off, and under the scrapes there's a lamp. See them to {planet|the plague worlds}. Every pirate out there knows what's in them and what it's worth."`,
      accept: `Solenne: "If you lose a freighter, tell me which one. I'll have to choose which half of the list goes without."`,
      decline: `Solenne: "Then they sail unescorted. I can't wait, eh? People are dying to a timetable."`,
      beats: [
        `The freighter masters fly with their cargo doors welded. One has family on a plague world and hasn't left his bridge since we sailed.`,
        `I costed the serum at what the board paid. It's worth more than our ship and both freighters together.`,
        `A raider pack shadowed the convoy for a whole system and never closed. Word has gone round the havens about crews who steal medicine.`,
      ],
      done: `The serum goes down in relays, and for the first time Solenne's curve bends. She checks it twice before she says so. "It works. This wasn't made in a year. It was made alongside the fever, by the same hand, eh?" She shows you a crate lid with a lamp stamped under the scraped paint. "Aurelian. Court issue. I'm the only one who's noticed, and I'd like that written down."`,
      recap: `You brought the serum through. It works, and it came from whoever loosed the fever: someone at the Aurelian Court.` },
    { title: 'The Quarantine Breaker', kind: 'bounty', boss: 'Archon Veyl', hull: 'dreadnought', client: 'Dr. Imre Solenne',
      blurb: 'Archon Veyl loosed the fever from a reliquary and is selling the cure. He waits in a dreadnought for the price to rise. End it.',
      offer: `Solenne has brought no notebook and no apricots. "Archon Veyl keeps the Court's reliquaries, the old things that are said to have come through the Rift before there was an Empire. One was a sealed jar, and he opened it." She is very calm. "He has the rest of the serum on a dreadnought at {system|the dead lanes}. I'm a doctor, Captain, and I'm asking you to kill a man."`,
      accept: `Solenne: "Thank you. I'll be at the clinic. I find I'd rather not watch."`,
      decline: `Solenne: "I see. Then I go on counting. Come and find me when the number bothers you."`,
      beats: [
        `The Court's reply to the board's protest came today. It runs to four lines and denies nothing.`,
        `Veyl's dreadnought sits in the dead lanes with her lamps lit, taking no prizes and hailing no one.`,
      ],
      taunt: `"The physician's captain. Thing is, neighbour, somebody carried it here. I only opened the jar, and I tell myself so every night."`,
      phases: [
        `"The Court kept that jar sealed since before it kept dates. I wanted to know why."`,
        `"Speak up. I'm going deaf, and I'd like to hear the last of this."`,
        `"Right you are. Mind what you carry when you go through. Somebody didn't."`,
      ],
      done: `The dreadnought's lamps go out one by one. The serum is recovered and the board gives it away. Solenne finds you at the bar and orders a drink, which is new. "The first patient came in a Wren, alone, from the direction of the Rift, and the fever was already old. Think about that before you cross, eh?" She drinks. "Wash your hands. It's all the advice I've got."`,
      recap: `You killed Archon Veyl. The fever was older than the galaxy: something carried through the Rift and kept in a jar.` },
  ] },

  { name: 'The Regent\'s Coin', trait: 'lawless',
    premise: 'The pirate kings are being paid in a coin nobody minted. The fence who cannot weigh it hires you to find out who is buying the Rim.',
    acts: [
    { title: 'Assay', kind: 'cargo', client: 'Nessa Tallow',
      blurb: 'The pirate kings are spending a coin nobody struck. The Chandler wants a strongbox of it weighed by someone who can.',
      offer: `The back room of the chandlery smells of tar. Nessa Tallow tips a coin onto the counter: dull gold, a crowned face. "Every king on the Rim spends these, you know, and no one struck them. Forty years in the trade and I can't tell you what it is." She shuts a strongbox and reads its tally under her breath. "Take these to an assayer I trust, at {planet|an honest port}. Stack it flat."`,
      accept: `Tallow: "Don't spend any. I've counted them twice, sunshine, and they came out different."`,
      decline: `Tallow: "Then I'll find a captain with less sense. Mind the door on your way out."`,
      beats: [
        `I counted the Chandler's coins at loading: two hundred. At the first jump there were two hundred and one. I've logged both.`,
        `Every haven we pass is flush. Crews that couldn't buy fuel last month are standing rounds, and they won't say who pays.`,
        `Imber held a coin against the old lamp fragment in his workshop. "So it's the same metal, and it isn't one I can name."`,
      ],
      done: `The assayer is a small exact woman called Odile Stang, who weighs the coin three times and then weighs the scale. "Gold? Gold, by every test, you know. It isn't gold. The face is no king on record, and the date on the rim is forty years from now. Noted." She writes a receipt. "Tell Tallow I'll need to see the kings' own strongrooms."`,
      recap: `You carried the pirate kings' new coin to an assayer. It has no mint, and it is dated forty years ahead.` },
    { title: 'The Toll King', kind: 'bounty', boss: 'Toll-King Brannoch Hesk', client: 'Nessa Tallow',
      blurb: 'Brannoch Hesk, the Toll King, was the first to take the Regent\'s coin. The Chandler wants his strongroom ledger.',
      offer: `Tallow is doing her accounts with the door bolted. "Brannoch Hesk. Calls himself the Toll King and holds {system|a crossroads system}. He was an actor with one corsair until he took this coin, and now three kings pay him." She taps the ledger. "Somebody's buying the Rim a throne at a time and I don't know who. I've always known who. Hesk keeps books, and I want them."`,
      accept: `Tallow: "Mind his corsair. He paid for it in that coin and it's never once broken down."`,
      decline: `Tallow: "Then I go on not knowing. Mark me, it puts my prices up."`,
      beats: [
        `The Toll King's rates are posted on every buoy in his space: so much a ton, in Regent's coin only. Ordinary credits are refused.`,
        `A skiff captain at a way-station says the Regent has never been seen. The coin comes by unmanned drone and is never short.`,
      ],
      taunt: `"NOW. I'M THE TOLL KING. A man I never met decided there'd be kings, boss, so take it up with him."`,
      phases: [
        `"I PLAYED A KING ON A STAGE ONCE. I ask you, I can't remember when I stopped."`,
        `"HE PAYS EVERY MONTH, TO THE DAY, AND ASKS FOR NOTHING. That frightens me more than you do."`,
        `"Take the books. There's a serial I follow, the Lantern Run. Somebody tell me how it ends."`,
      ],
      done: `Hesk's ledger is honest bookkeeping from first page to last. Tallow reads it under her breath. "Payments in, from 'the Regent'. No ship, no haven, no bank." She turns it round. On the first page, in Hesk's hand: "Cannot remember being anything else." She shuts it and squares it on the counter. "Stang went to weigh another king's hoard. She hasn't signalled since the nebula."`,
      recap: `You broke the Toll King and took his books. Every pirate throne is paid for by one unseen Regent.` },
    { title: 'The Assayer\'s Scale', kind: 'rescue', wreck: 'assayer\'s sloop', client: 'Nessa Tallow',
      blurb: 'The assayer went into the nebula to weigh a king\'s hoard and has not come out. Find her sloop and bring her people back.',
      offer: `Tallow has shut the shop, which the haven has never seen. "Odile Stang went into the nebula at {system|the murk} with her scales and two clerks. She found something, you know, because somebody took the trouble to stop her." She counts out old, ordinary credits. "Bring her out. I've three sisters and no friends, sunshine. Stang's the nearest I've got."`,
      accept: `Tallow: "If she's alive she'll be weighing something. Look for a small lamp."`,
      decline: `Tallow: "Then say so and go. I'll write it in my diary."`,
      beats: [
        `Nebula. Somewhere in here is an assayer's sloop, and whoever objected to it.`,
        `Found a drone adrift, unmanned and unmarked, with a hold full of the Regent's coin. Its course ran in from the Rift side.`,
        `A faint signal on the merchants' band: a string of numbers, repeated. They're weights. She's still taking readings.`,
      ],
      done: `Stang comes aboard holding her scales to her chest. "Don't thank me, I've done nothing. I weighed a hoard. An hour later I weighed it again and it was heavier. Heavier, you know. The coin's a piece of somewhere else, and it's putting on weight as it settles." She takes tea. "The drones come from the Rift. He's paying the Rim into existence. I'd like to go home now."`,
      recap: `You rescued the assayer. The Regent's coin comes from the Rift side, and grows heavier the longer it stays.` },
    { title: 'The Regent', kind: 'bounty', boss: 'Regent Corvin Sorn', client: 'Nessa Tallow',
      blurb: 'The Regent has come to see his kingdoms: one dreadnought at the galaxy\'s edge. The Chandler wants him ended before he pays for anything else.',
      offer: `Tallow has the coin on the counter again and won't touch it. "He's come in person. Regent Corvin Sorn, one dreadnought, at {system|the edge}. The kings are sailing to kneel." She looks older. "I asked myself when the kings first came to the Rim. I was here, you know. I remember them always having been here, and that's not the same thing." She pushes a purse across.`,
      accept: `Tallow: "Don't let him talk long. I've a feeling he's very reasonable."`,
      decline: `Tallow: "Then we'll all have a king by spring, and I don't kneel well."`,
      beats: [
        `The edge of the chart. Royal corsairs lie hove to in ranks with their lamps dimmed. None of them moved to stop us.`,
        `The dreadnought carries no name and no flag, only the crowned face from the coin, twelve decks high.`,
      ],
      taunt: `"Look, boss! I was a king where I came from, so when I crossed there were kings here. Wipe your feet."`,
      phases: [
        `"I didn't conquer this place. I remembered it, and the coin's the remembering made solid."`,
        `"I've never fired a gun, not once. I pay people. Might as well learn. Which lever?"`,
        `"I wrote home forty years and got no answer. Be kinder to this place than I was."`,
      ],
      done: `The dreadnought breaks up, and in every haven the coin goes dull as lead. The kings come to themselves, unsure why they command fleets. Tallow pays in old credits and weighs them first. "He said he made all this by arriving. Men say anything when they're losing." She is quiet a moment. "Mark me, though, I still can't remember them coming." The Rift is open.`,
      recap: `You killed the Regent, who claimed he had carried the pirate kingdoms across the Rift in his memory.` },
  ] },

  { name: 'The Lamplighters', trait: 'sparse',
    premise: 'Someone is putting out the lamps the Aurelians keep at every jump point. The orders are signed by an officer you met a long time ago, in a corner booth.',
    acts: [
    { title: 'The Unlit Lamp', kind: 'pass', client: 'Lector Serapha Oriel',
      blurb: 'A jump-point lamp has gone out, for the first time in the Empire\'s records. Carry a Lector of the Court to see why.',
      offer: `The Aurelian at the end of the bar is plainly dressed and hoarse. "You there. Lector Oriel. I keep lamps. So. One's gone out, at the jump point beyond {planet|the far port}. Nine reigns and not one out, and now one. One!" It seems to amuse her. "No Court ship may be seen to hurry, and yours may. Look here, I hold my breath through jumps, so don't talk to me until we're through."`,
      accept: `Oriel: "Good. You'll ask what the lamps are for. They all do, and I'm not allowed to say."`,
      decline: `Oriel: "So. I'll wait for a captain who's curious. It won't take long on this pad."`,
      beats: [
        `The Lector asked for a small table and some oil. She trims a travelling lamp at each change of watch and keeps it by her.`,
        `I asked what the lamps are for. Oriel: "They're so that we're remembered correctly. By whom, I mayn't say."`,
        `Passed the dark jump point. No lamp. The stars beyond it looked fainter than the chart has them.`,
      ],
      done: `Oriel examines the dead lamp for an hour, in gloves. "It didn't fail. It was put out. The core's been cut free and taken by somebody who knew which bolt to turn first." She straightens up. "There are four thousand lamps. I write to the other keepers, and eleven more have gone dark this month along the thin lanes. Twelve, with this. Somebody's working down the line."`,
      recap: `You carried Lector Oriel to a jump-point lamp that had been put out on purpose. Eleven more have followed.` },
    { title: 'The Snuffer', kind: 'bounty', boss: 'Snuff Marrow', hull: 'sentinel', client: 'Lector Serapha Oriel',
      blurb: 'A wrecker called Snuff Marrow is putting out the lamps for pay, from a stolen frigate. The Lector wants him stopped and his paymaster named.',
      offer: `Oriel has a map with the dark lamps inked in, a line walking toward the edge. "A wrecker. Silas Marrow, whom his crew call Snuff, in a frigate he didn't buy. He's paid by the lamp, and he's at {system|a system on the dark line}." She folds the map. "I'm forbidden to ask an outsider to shed blood for the Court. So. I'm saying where you can hear it that it would be convenient."`,
      accept: `Oriel: "I didn't hear that. Bring me his orders, which I also haven't asked for."`,
      decline: `Oriel: "Then another lamp tonight and another tomorrow. I'll count them for you."`,
      beats: [
        `Along the dark line the jumps feel longer, and the fuel gauge agrees. Imber says the distance is the same and only the cost has changed.`,
        `A hauler stranded at a dark point says Marrow never loots the ships that go astray. He takes the lamp core and leaves.`,
      ],
      taunt: `"The lamp lady's captain. ... Other side, I'm deaf on the left. ... I'm turning off lights in empty rooms, Cap, and she pays by the lamp."`,
      phases: [
        `"You know what they're for? No. Me neither. ... I was told I'd sleep better not knowing."`,
        `"Look. ... Make me an offer. People never haggle with me, they just shoot."`,
        `"Navy paper. ... She said one captain keeps coming through and it gets bigger every time. Is that you?"`,
      ],
      done: `Marrow's frigate carries a hold of lamp cores, each tagged in a tidy official hand, and orders on Federation Navy paper with a rubber spider folded into them. Oriel reads the signature and sits down for the first time. "The Court doesn't know this name." She shows you. You have known it a long time. "The cores can be relit if they reach the line. Who is Ysolde Marr?"`,
      recap: `You stopped the wrecker Snuff Marrow. His orders to put out the lamps were signed by Commander Ysolde Marr.` },
    { title: 'Oil for the Lamps', kind: 'convoy', client: 'Lector Serapha Oriel',
      blurb: 'Two Court tenders carry relit cores back to the dark line. Everything that prefers the dark will be waiting. See them through.',
      offer: `Two Aurelian tenders sit on the pad with lamps burning at every port. Oriel watches them load, counting crates. "The cores, relit. If they reach {planet|the line} the dark stops spreading. The Court assigns no escort, because the Court doesn't admit there's anything to escort." She turns to you. "Look here, I'll tell you one thing I shouldn't. The lamps don't light the lanes. They hold them still."`,
      accept: `Oriel: "Stay close to them. A lamp's easier to put out than to light."`,
      decline: `Oriel: "Then they sail alone, and I'll be aboard the first of them."`,
      beats: [
        `The tenders fly with every lamp lit. In the dark stretches the stars behind them look steadier once they've passed.`,
        `I've been reading Marr's orders. Her reason is in a footnote: "Each galaxy he makes is built from the last. The lamps are the pattern. No pattern, no next one."`,
        `A Navy cutter with no transponder paced the convoy at long range, then signalled once by lamp: "Please do not."`,
      ],
      done: `The first core goes back into its housing and catches. Along the lane, one after another, the dark points light. Then a hail comes in on the old Naval Intelligence band, in a voice you last heard over a drink she didn't finish. "So. You always were thorough. Come to the edge and I'll explain what you've been doing. You won't like it, and I don't either."`,
      recap: `You brought the relit lamps back to the line. Commander Marr has asked to explain herself, at the galaxy's edge.` },
    { title: 'The Last Lamp', kind: 'bounty', boss: 'Commander Ysolde Marr', hull: 'aegis', client: 'Lector Serapha Oriel',
      blurb: 'Commander Marr crossed the Rift behind you and has been putting out the lights ever since. She waits at the edge in a cruiser. Hear her out, or do not.',
      offer: `Oriel lights the lamp on your table herself. "She's at {system|the edge}, in a cruiser, beside the last lamp before the Rift. If it goes out, the Court's scholars think there's nothing for the next galaxy to be built from. She thinks so too." The Lector looks straight at you, which Aurelians don't do. "She may be right that it should stop. I keep lamps. I can't be the one to decide."`,
      accept: `Oriel: "Whatever you choose, choose it. Don't only do what you did last time."`,
      decline: `Oriel: "Then the last lamp goes out while you think, and that's a decision as well."`,
      beats: [
        `The edge. One very old lamp is burning beside the Rift, and one cruiser is holding station beside it with her guns cold.`,
        `Marr's first signal is a list: every galaxy behind us by name, and beside each the word "larger".`,
      ],
      taunt: `"So. I asked you to carry one crate. I've followed you ever since, and every sky you make is bigger and crueller than the last."`,
      phases: [
        `"War, fever, kings. You carried each of them across and never looked in your own hold."`,
        `"I read the whole file. It's yours, all of it, and I'm the only officer left who has."`,
        `"Then light your lamps. Carry something better through this time."`,
      ],
      done: `The cruiser goes dark beside the last lamp, and the lamp stays lit. Oriel trims it with her own hands. "She wasn't wrong about what you carry. She was wrong that it can't be helped." She gives you the travelling lamp from her table, which is not done. "Take it through. Think of somewhere kind." Beyond the Rift, you suspect, a woman in a civilian coat is already waiting in a corner booth.`,
      recap: `You fought Commander Marr at the last lamp. She said each galaxy is made from what you carry, and asked you to carry better.` },
  ] },
];
const arcOf = arc => (typeof arc === 'number' ? STORY_ARCS[((arc % STORY_ARCS.length) + STORY_ARCS.length) % STORY_ARCS.length] : STORY_ARCS.find(a => a.name === arc)) || null;
// Everything written for one act, filled from ctx ({planet}, {system}). arc: index (cycled) or name.
export function storyText(arc, act, ctx) {
  const a = arcOf(arc), s = a && a.acts[act]; if (!s) return null;
  const c = derive(ctx), f = t => (t ? cap(fill(t, c)) : '');
  return { arc: a.name, title: s.title, kind: s.kind, blurb: s.blurb, client: s.client || '', boss: s.boss || null, hull: s.hull || null,
    offer: f(s.offer), accept: f(s.accept), decline: f(s.decline), beats: (s.beats || []).map(f), taunt: f(s.taunt), phases: (s.phases || []).map(f), done: f(s.done), recap: f(s.recap),
    previously: a.acts.slice(0, act).map(x => x.recap) };
}

// ---- the Rift: one entry in the captain's log after each crossing. The mystery moves a step each
// time; after the last, the codas cycle. n counts crossings from 1.
export const EPILOGUES = [
  `First entry, new galaxy. There is a Meridian Federation here. Same flag, same forms, same shade of blue. I asked a customs clerk how long the Federation had held these lanes. "Always," he said, and stamped my hand. Nobody on this side finds that odd. I am trying not to.`,
  `Lowry laid the old charts over the new. They do not match, but they rhyme: a capital where a capital was, a Rim where the Rim was, only farther off. "Like a coat cut for a bigger man from the same pattern," she said. Then she filed the old charts, because Lowry files everything.`,
  `Imber came to the bridge with the builder's plate off the new shuttle. Same yard, same year, same number as the first ship we ever flew. He had checked it against the old log. He screwed it back on himself and asked that it not be discussed. It is not being discussed.`,
  `An Inspector Prynne stopped us today. New galaxy, same moustache. He had a note about us, in his own hand, that he did not recall writing. I said we had met. He said that was unlikely; he had only just been transferred. From where, he could not at once remember.`,
  `There will be a woman in a corner booth soon, with a Navy haircut, asking about a sealed crate. I do not know how I know. I know what she will say when I accept, and I know that I shall accept. I have started choosing my seat with care.`,
  `Sold the Academy an Aurelian casket with a Federation fuel gauge inside it. Older than the Federation, their man said, then asked me to forget he had said so. The Empire hangs people for exporting such things. I begin to see it is not about the gold. A relic is a thing that came through.`,
  `A steward told me, late and for money, why the Empire keeps a lamp lit at every jump point. "So that whoever comes through next remembers us correctly." I asked who comes through. He looked at me for some time. Then he trimmed the lamp on my table, very carefully, and left it burning.`,
  `This galaxy is larger than the last, as the last was larger than the one before. More stars, longer lanes, harder pirates. Lowry says a thing that grows each time it is copied is not being copied. It is being remembered, by someone who has seen more since.`,
  `The rival hailed today, in a galaxy neither of us had any business sharing. "I do not know how I came here either. I only know that wherever you are, there is a purse, and I am flying for it." Either I carried my rival across, or my rival carried me. We have agreed not to settle that one with a duel.`,
  `The Aurelian scripture, pieced together from four stewards and a forger: the first to cross was Aurel, alone, grieving for a home. On the far side there was a home. That is all of it. Their pride makes more sense now. They were the first thing anyone carried through.`,
  `So: war, in a galaxy that somebody entered angry. Fever, where somebody crossed sick. Kings, where a king came through. What you carry across is what you find. I have been asking the crew, lightly, what we were carrying last time. Nobody remembers anything but cargo.`,
  `Imber has weighed the ship again. She is heavier than her parts, by a little, and by a little more each galaxy. He no longer blames the scales. "It is not in the hold and it is not in the tanks," he says. "It is in us." The purser lists it under Legacy, and carries it forward.`,
  `We found a beacon at the mouth of the Rift, on the near side, very old, pointing back the way we came. It sends one registry, over and over. Ours. Lowry dated the casing: older than the ship, older than I am. Somebody wanted to be sure we could be found. It may have been us.`,
  `Nobody goes back. I have asked in every haven and every Admiralty: the Rift opens one way. So nobody can tell me whether the galaxies behind us are still there, lamps lit and lanes busy, or whether they went out like a room when the door is shut. A pirate once told me he knew. I was paid to stop him talking.`,
  `I asked Lowry what she thinks lies at the end. "There is no end, Captain. There is a first one, though. Somewhere behind us is a galaxy nobody carried anywhere: the one that was simply there." She turned a page. "I should like to see its books."`,
  `A resolution, for the log. Next time, before I cross, I shall try to carry something better. A quiet sky. An honest customs man. Lanes with nobody waiting on them. Imber says it does not work like that. Lowry says nobody has tried. The Rift says nothing. It only opens.`,
];
const CODAS = [
  `Across again. The same flags, more stars. I have stopped being surprised, and begun to be careful what I think about on the way through.`,
  `Another galaxy. Prynne was waiting at the first customs post. He apologised for the coincidence, and wrote it down.`,
  `New sky. I tried to carry a quiet one. There are fewer pirates at the first jump point than last time. Fewer by one. It is a start.`,
  `The shuttle again, the same number on her plate. I have stopped taking it off to look. I pat it, going aboard. Imber pretends not to see.`,
  `Lowry has begun a ledger of galaxies. One line each: name, size, what was wrong with it. She has left a column for "cause" and filled it in pencil.`,
  `Through. A steward on the first Aurelian world lit a lamp as I passed and said, to nobody, "Remembered correctly, this time." I am choosing to take that as praise.`,
  `Another crossing. The rival was there before me, and bought the first drink. "Same again?" I said yes. It always is.`,
  `Arrived. Somewhere behind us the lamps are still lit, or they are not. I have decided to believe they are. It costs nothing, and Lowry has found no way to charge for it.`,
];
export function epilogue(n) {
  n = Math.max(1, Math.floor(+n || 1));
  return n <= EPILOGUES.length ? EPILOGUES[n - 1] : CODAS[(n - EPILOGUES.length - 1) % CODAS.length];
}

// ================================================================================ faction strings
export const STRINGS_EXTRA = {
  none: { name: 'The Open Ledger', perk: 'Guild Seal', steps: [
    [{ title: 'Escrow', blurb: 'A strongbox between two harbourmasters who do not trust each other. Carry it unopened from one to the other.', kind: 'cargo' }],
    [{ title: 'Bad Debt', blurb: 'A captain borrowed from the Guild, bought guns with the money and stopped answering letters. The Guild wants the account closed.', kind: 'bounty' }],
    [{ id: 'a', title: 'The Strike (for the Guild)', blurb: 'A raider is feeding on a mining port while its miners are on strike. The Guild wants the raider gone and the ore moving.', kind: 'bounty' },
     { id: 'b', title: 'The Strike (for the miners)', blurb: 'The miners say the raider is the Guild\'s excuse. They want their strike fund carried in, with rifles packed under it.', kind: 'cargo', contraband: 'arms', rep: { none: -6, reb: 5 } }],
    [{ need: 'a', title: 'Paid in Full', blurb: 'With the raider gone the ore convoy can sail. See it to the smelters and the Guild will put its seal on you.', kind: 'convoy' },
     { need: 'b', title: 'Collective Bargaining', blurb: 'The Guild has hired a privateer to break the strike. The miners want him stopped before he starts.', kind: 'bounty', rep: { none: -4 } }],
  ] },
  pir: { name: 'The Brethren\'s Table', perk: 'Black Ticket', steps: [
    [{ title: 'A Gift for the Table', blurb: 'A cask of Dreamleaf for the captains\' table at a haven. Carry it past the patrols and the Table will deal with you.', kind: 'cargo', contraband: 'stims' }],
    [{ title: 'Man Overboard', blurb: 'A patrol sweep left a Rim crew adrift in a dead ship. The Table does not leave its own. Fetch them.', kind: 'rescue' }],
    [{ id: 'a', title: 'The Turncoat (for the Table)', blurb: 'A captain took a pardon and a Navy cutter, and is selling the havens one by one. The Table wants him sunk.', kind: 'bounty', foe: 'fed', rep: { fed: -6 } },
     { id: 'b', title: 'The Turncoat (for the reward)', blurb: 'He wants out of both lives and will pay to be carried to a lawful port. The law will be grateful and the Table will not.', kind: 'pass', to: 'fed', rep: { fed: 10, pir: -8 } }],
    [{ need: 'a', title: 'The Long Night', blurb: 'The flagship he guided is coming for the haven anyway. Meet it before it arrives.', kind: 'bounty', foe: 'fed', rep: { fed: -6 }, up: 1 },
     { need: 'b', title: 'Both Flags', blurb: 'Both sides will talk to you now. Lead a prisoner exchange across the line.', kind: 'convoy' }],
  ] },
};
export const STRING_ALT_EXTRA = {
  none: [
    [{ title: 'Dead Letters', blurb: 'Forty years of undeliverable mail, which the Guild\'s charter obliges it to deliver. Take the sack to the dead-letter office.' }],
    [{ title: 'The Assessor', blurb: 'A salvage assessor has been arranging the wrecks he values. The Guild wants his office closed.' }],
    [{ title: 'The Light Dues (for the Guild)', blurb: 'Someone is charging ships to pass the harbour beacon. The Guild wants the collector removed.' },
     { title: 'The Light Dues (for the keepers)', blurb: 'The collectors are the beacon\'s own keepers, unpaid for a year. They want their arrears carried in, and something to hold the tower with.' }],
    [{ title: 'Fair Passage', blurb: 'The beacon is the Guild\'s again and a month of freighters can sail. Lead them out.' },
     { title: 'The Receiver', blurb: 'The Guild has sent a receiver to repossess the beacon. The keepers want him turned away.' }],
  ],
  pir: [
    [{ title: 'The Dowry', blurb: 'A haven wedding, and the bride\'s portion is paid in Dreamleaf. Deliver it past the patrols.' }],
    [{ title: 'Marooned', blurb: 'A patrol put a whole Rim crew off on a dead hulk twelve days ago. Bring them home.' }],
    [{ title: 'The Chart-seller (silence her)', blurb: 'A navigator sold the havens\' approaches and now sails under a lawful flag. The Table wants the charts sunk with her.' },
     { title: 'The Chart-seller (deliver her)', blurb: 'She says she sold them the wrong charts, and wants out before either side checks. She pays well to reach a lawful port.' }],
    [{ title: 'Unwelcome Guests', blurb: 'A warship is feeling its way up the haven\'s approach. Meet it.' },
     { title: 'Parley', blurb: 'Both flags want prisoners back. Lead the exchange, in convoy, across the line.' }],
  ],
};

// The scenes. STRING_TEXT[gov].steps[step][branch] is a pair [first telling, second telling]; branch
// is 'x' for the unbranched jobs, 'a' / 'b' for the choice (step 2) and for what follows it (step 3).
// Scenes take {planet}, {system}, {name} (the quarry), {toName} and {foeAdj} (the power a branch
// turns to or on; stringText derives them from ctx.to / ctx.foe).
const ST = (title, offer, accept, decline, done) => ({ title, offer, accept, decline, done });
export const STRING_TEXT = {
  fed: { contact: 'Sub-Registrar Wendel Orme, Lane Office',
    intro: `A Federation clerk in a grey tunic has started taking the stool next to yours. He hums over a file, and stops when he sees you looking.`,
    finale: `The Meridian Line is finished. The Federation grants its Letter of Marque: better terms in its ports, and its restricted gear.`,
    dilemma: [
      { text: `Major Tiller of the Colonial militia was to defect. Deliver her to Naval Intelligence as agreed, or take her home now that she has changed her mind.`,
        a: `Loyal. The Federation gets her charts, and the string ends with the Navy's strike on the raiders' flagship.`,
        b: `Pays more. {toName|The other side} will be grateful and the Federation will not. The string ends with a relief convoy across the border.` },
      { text: `Lem Gant, a cipher clerk, wants asylum. Deliver him to the Navy, or take his money and return him before the Federation learns he was planted.`,
        a: `Loyal. The Navy reads the other side's mail, and the string ends with an ambush on a raider flotilla.`,
        b: `Pays more. {toName|His own side} will be grateful and the Federation will not. The string ends with a convoy neither navy can admit to.` },
    ],
    steps: [
      { x: [
        ST('Customs Run',
          `A man in a grey tunic takes the stool beside yours and sets a form on the bar, humming. He stops. "Sorry. Sub-Registrar Orme, Lane Office. Your name's come up, master, and favourably. I mean, so far." He taps the form. "Tax ledgers for {planet|the sector office}, nine crates. No one wants them, so no one will attack them. That's why we use them as a test."`,
          `Orme: "Sign there, and there. The Federation does remember who does the dull work. I mean, I remember, and I file it."`,
          `Orme: "That's noted. It'll be offered once more. All in good time."`,
          `The ledgers are counted and receipted in triplicate. A note from Orme comes by official post, with a dumpling stain on one corner: "Delivered complete and on time, which is rarer than you'd think. I've put your name forward for something less dull. Form to follow."`),
        ST('Census Rolls',
          `A clerk in grey sets a docket beside your glass and squares it to the edge of the bar. "Sub-Registrar Orme, Lane Office. Ten years of colony census returns, on paper, for {planet|the archive}. The archive wants paper. I mean, I've asked why, and I got a form back." He hums a bar and stops. "It's the dullest cargo we have, and it tells us what sort of captain you are."`,
          `Orme: "Sign, initial, and sign again. Thank you, master. Mind the top box, it's the one they count first."`,
          `Orme: "Recorded. The rolls have waited ten years and they'll wait a little longer."`,
          `The archivist counts every box and finds none missing. Orme's note: "The archive has no complaints, and that hasn't happened in my time. I've put your name forward for something with fewer boxes. My marrow came second at the station show, since you didn't ask."`),
      ] },
      { x: [
        ST('Clear the Lane',
          `Orme has a chart with one lane marked in red pencil, and he is humming over it. "A raider, {name|not yet named}, has taken three convoys on the border run at {system|the border}. The Navy's busy elsewhere. I mean, I'm allowed to say that much." He lays down a warrant. "You're a private citizen with guns. The Lane Office finds that irregular, and this month it finds it useful."`,
          `Orme: "The warrant covers the raider and no one else. Bring back proof, master, I have to attach it."`,
          `Orme: "Very well. The lane stays closed, and I write down that a civilian declined. There's a box for it."`,
          `Orme countersigns the bounty himself. "The border run opens again tomorrow. The convoy masters asked whom to thank, and it isn't policy to say." He looks pleased with himself. "I mean, I said it wasn't policy quite loudly, and I was looking at your ship."`),
        ST('The Toll-taker',
          `Orme unrolls a lane chart and points with a pencil. "Somebody at {system|a border system} is charging merchants a toll to use a Federation lane. He gives receipts, and they're better printed than ours." A warrant follows. "The Navy wants it stopped. I'd like one of the receipts for the file, I mean, if one survives."`,
          `Orme: "The warrant names {name|him by description}. Please be sure it's the right pirate. The forms for a wrong one take a month."`,
          `Orme: "Then merchants go on paying twice. I'll note that you were asked."`,
          `Orme turns the pages of the toll-taker's receipt book for some time. "Numbered, dated and countersigned. He'd have made a good clerk." He stamps your bounty. "The lane's free again, master. Well, it's taxed by us and by no one else."`),
      ] },
      { a: [
        ST('The Defector (deliver her)',
          `Orme isn't alone. The woman with him wears a plain coat and stands like an officer. "Major Nan Tiller, lately of the Colonial militia staff. She wants to come over, with what she knows. Naval Intelligence will receive her at {planet|the receiving station}." Tiller's hands aren't steady. Orme hums, and stops. "That's the loyal course. I'm obliged to tell you there's another."`,
          `Orme: "Thank you. Deliver her in good health. I mean, Intelligence wants her able to talk."`,
          `Orme: "Then she waits here, and so do the people hunting her."`,
          `Two quiet men meet Major Tiller at the lock. She looks back once, at the ship. Orme's note is short: "Received. Her charts show where the raiders winter. The Federation is grateful, in triplicate, and has one more task for you."`),
        ST('The Cipher Clerk (deliver him)',
          `The man beside Orme is small and neat and keeps looking at the door. "Mr. Lem Gant, a cipher clerk from the other side's signals office. He knows their codes and wants asylum at {planet|the receiving station}." Orme lowers his voice. "Deliver him and the Navy reads their mail for a year. He may suggest something else to you. I mean, clerks do. I'm one."`,
          `Orme: "Carry him carefully, master. Everything he's worth is in his head."`,
          `Orme: "He can't wait long, and nor can a code. They change them every season."`,
          `Gant is walked away between two officers, already reciting key tables. Orme's note: "The codes are good. They've given us a raider flotilla's rendezvous, among other things. One more job, and then the Admiralty would like to put something in writing."`),
      ], b: [
        ST('The Defector (let her run)',
          `Tiller finds you alone after Orme has gone. "I've changed my mind. I've a sister on the outer farms, and I can't spend my life in a safe house explaining her to strangers." She puts what she has on the bar, and it isn't much. "Take me home, to {planet|my own people}. They'll forgive me. The Federation won't forgive you, and I know that's what I'm asking."`,
          `Tiller: "Thank you. I'll tell them a Federation friend brought me home. They'll be years working that out."`,
          `Tiller: "No. Of course not. It was a lot to ask of a stranger."`,
          `A militia boat comes up to meet her, and somebody aboard is crying before the locks are joined. Orme's note comes next day, unsigned: "Your conduct is on file. Off the file, the Federation still needs someone both sides will speak to, and I mean, that's now you. I'm not as cross as I ought to be."`),
        ST('The Cipher Clerk (send him back)',
          `Gant is waiting by your ship, alone, and no longer nervous. "I was planted. You'd guessed, I watched you do it. If Orme's people question me properly they'll know inside a week." He names a sum, and it's a good one. "Take me home, to {planet|my own side}, before they work it out. My people pay what they owe."`,
          `Gant: "Sensible. The codes I gave them were real, if that helps. They were last year's."`,
          `Gant: "Then I go to the safe house, and we find out how long I last there."`,
          `Gant is met by people who give no names and pay in full. Orme's note is one line: "We know. Both sides now treat you as a channel, and there's a use for that." A second line is in pencil: "I filed the report on you myself. I hummed the whole time."`),
      ] },
      { a: [
        ST('The Line Holds',
          `Orme has the Major's charts spread across two tables. "The raiders winter at {system|a system past the border}. Their flagship's there now: {name|a heavy ship}. The Navy will strike, and it wants you at the front. I mean, you're deniable, and you've proved hard to kill." He hands you a pennant. "Unofficially, master, that's an honour. I asked for it to be."`,
          `Orme: "Lead them in. I'll be at my desk with the casualty forms, hoping not to need them."`,
          `Orme: "The strike will wait a little, though not long. The season's turning."`,
          `The flagship is gone and the lane is the Federation's again. Orme meets you at the pad in dress uniform, pulling at the collar. "The Admiralty has drawn up a Letter of Marque. Vellum, a ribbon, and nine pages of conditions. I'd read the conditions, master. I wrote four of them."`),
        ST('Broken Code',
          `Orme unseals a folder. "A raider flotilla meets at {system|a dead system} in four days to divide a season's takings. Their flagship is {name|a heavy ship}. The Navy will arrive second." He looks at you over the folder. "It would like you to arrive first. I mean, so there's something left to arrive at."`,
          `Orme: "You have the place, the hour and the order they arrive in. I've never handed anyone that much before."`,
          `Orme: "The code changes in a week. After that I've only guesses to give you."`,
          `The flotilla's flagship never reaches its own meeting. Orme brings the Letter of Marque himself. "From the Admiralty, with a ribbon. You're a lawful private ship of war now. I mean, patrols salute you, and I may give you orders and call them requests."`),
      ], b: [
        ST('A Quiet Word',
          `Orme looks like a man who has been told off and didn't mind. "You went against the Lane Office. The other side trusts you now, and no Federation officer can say that. So." A convoy order. "Relief supplies for the border worlds, bound for {planet|the far side}. Neither navy will fire on a convoy you're leading. I mean, that's the theory, and I wrote it."`,
          `Orme: "Please bring them all through, master. What's left of my career is riding with you."`,
          `Orme: "Then the border worlds wait, and I've been wrong about you twice."`,
          `The convoy crosses the line with a patrol of each flag watching and neither firing. Orme sends the Letter of Marque by courier: "Earned irregularly. The Admiralty objected, and I pointed out you're the only captain both sides have failed to shoot. They signed. Mother says well done."`),
        ST('Back Channel',
          `Orme sits down heavily. "You took their man home. They're grateful, and we're officially furious." A convoy order with two sets of seals. "Both sides owe you a favour, and one wants a convoy walked across the line to {planet|the far side}: prisoners' mail, medicine, and a few people no one admits to holding. No navy can escort it. You can."`,
          `Orme: "Walk them over gently. Half that convoy isn't on any form."`,
          `Orme: "Then it doesn't sail, and I tell both sides their favourite captain was busy."`,
          `The convoy crosses with both fleets looking the other way. Orme hands over the Letter of Marque. "The Admiralty wanted you charged. I said you were the only back channel we have, and it's a charter now. I mean, it was close. I'm not sure any of it means much, master, but I filed it properly."`),
      ] },
    ] },

  reb: { contact: 'Speaker Hattie Fallow, of the outer farms',
    intro: `A woman in a canvas jacket has been asking the bar what you fly and who owns it. There is a Speaker's sash folded in her pocket.`,
    finale: `Free Stars is finished. The Colonies vote you a Free Trader's Charter: better terms in their ports, and their restricted gear.`,
    dilemma: [
      { text: `A pirate is taxing the outer farms. Hunt him for the militia, or run rifles past Federation customs so that the farms can defend themselves.`,
        a: `Loyal. The raider dies, the militia stays strong, and the string ends with the first harvest convoy in years.`,
        b: `Pays more, and the cargo is contraband. The Federation thinks less of you and the Rim a little more. The string ends with a foreign warship over the armed farms.` },
      { text: `A pirate is collecting the outer colonies' taxes for himself. Take the militia's counter-offer, or carry the colonies the guns they would rather have.`,
        a: `Loyal. The tax farmer is closed down, and the string ends with the outer worlds' first market convoy.`,
        b: `Pays more, and the cargo is contraband. The Federation thinks less of you and the Rim a little more. The string ends with a foreign warship counting the new guns.` },
    ],
    steps: [
      { x: [
        ST('Seed Stock',
          `The woman who sits down across from you has soil under her nails. "Hattie Fallow. I speak for the outer farms. Now, what do you fly, and who owns it? I ask everybody." She listens to the answer. "Good. {planet|An outer colony} has missed two harvests, and the seed for the third is on your pad. If it's late they plant late, and if they plant late they bury people in spring."`,
          `Fallow: "Then go, and don't stop to trade on the way. My cousin runs the exchange, so I'd hear of it."`,
          `Fallow: "Fair enough. It isn't your harvest. I'll ask the next ship on the pad."`,
          `The colony turns out to unload by hand, with children carrying sacks as big as themselves. Fallow's message comes by the grain boat: "Planted on the last good day. They've named a goat after your ship, which is a compliment out here. I laughed, I'll admit."`),
        ST('Pump Parts',
          `A woman in a canvas jacket puts a perished gasket on the table. "Hattie Fallow, outer farms. Now, what do you fly? Good, that'll carry it. The aquifer pump's failed at {planet|a dry world} and the new one is crated on your pad. The reservoir has eleven days in it, and I've spent one of them finding a ship."`,
          `Fallow: "Don't stop for anything. If you see a bargain on the way, look at something else."`,
          `Fallow: "Then I spend another day looking, and that leaves them ten."`,
          `The pump is running before your engines are cold. Fallow's message: "Water at the standpipes by nightfall. An old man here wants to pay you in melons, and I've told him you'll take them. Don't make a liar of me, pet."`),
      ] },
      { x: [
        ST('Lost Shepherd',
          `Fallow has a handwritten passenger list. "A colony transport left for the outer worlds with two hundred settlers and stopped answering near {system|the dark stretch}. The Federation says it isn't their lane, and the militia has three boats and a harvest to guard." She smooths the list flat. "I know every name on this. I'd take it kindly if I didn't have to cross any out."`,
          `Fallow: "Bring them in, all of them. I've counted, and I'll count again at the ramp."`,
          `Fallow: "Then I keep asking. Somebody out here has a spare week."`,
          `Two hundred settlers come down the ramp, and Fallow ticks each name with a carpenter's pencil. At the end she counts the ticks twice. "All of them. I didn't think I'd get all of them." She clears her throat. "Now. You're staying for supper, and that wasn't a question."`),
        ST('Overdue',
          `Fallow has a list of names in a child's exercise book. "A settler ship, three weeks late, last heard near {system|the dark stretch}. No one official is looking for her." She shuts the book. "I taught half these people their letters. Go and look. If the news is bad, I'd sooner have it from somebody who went."`,
          `Fallow: "Three weeks is a long time on a small ship. Take blankets, and take food that doesn't need cooking."`,
          `Fallow: "Then there's no one looking. I'll tell their families somebody was asked."`,
          `They come aboard thin, pale from the emergency lamps, and angry at how long it took. Fallow says it's the best noise she has heard all year. "Every one of them. Supper's at six. Bring your engineer, he looks as if he lives on tea."`),
      ] },
      { a: [
        ST('Militia Work',
          `Fallow has the militia captain with her, a big bearded man holding a mug. "This is Abel Cotter. A pirate, {name|a raider}, has been taxing the outer farms from {system|the next system}. He takes a tenth of everything and he isn't gentle about it." Cotter, flat: "Look, we'll pay to see him gone. It's all the money the militia has." Fallow: "That's the honest road. The farms have another idea, and they'll find you."`,
          `Fallow: "Good. Do it by the book, and do it clean. We want him gone, not talked about."`,
          `Fallow: "Then he takes another tenth, and we haven't many tenths left."`,
          `Cotter puts his mug down to shake your hand, which Fallow says he has never done for anyone. "The farms can breathe," she says. "The first harvest convoy in years is forming up, and they want you at the head of it. The Federation didn't lift a finger, and we'll remember who did."`),
        ST('The Tax Farmer',
          `Fallow brings Abel Cotter of the militia and a jar of something home-distilled. "A pirate, {name|a raider}, has been collecting the outer colonies' taxes for himself, at {system|the next system}. He sends assessments and charges a late fee." Cotter: "Look, we've a counter-offer. It's everything in the militia chest." Fallow: "That's the straight road. Some of the colonies want a crooked one, and they'll explain it themselves."`,
          `Fallow: "Good. Send him his final demand. Ha!"`,
          `Fallow: "Then he goes on assessing. He's more regular than our own treasurer."`,
          `Cotter buys a round for the whole bar, which empties the militia chest again. Fallow: "The outer worlds have something to sell for the first time in years. Market day's coming, and their freighters want somebody to lead them."`),
      ], b: [
        ST('Guns for the Farms',
          `Three farmers have cornered you by the door with their hats in their hands. "We don't want protecting. Protection goes home in spring. We want rifles." The oldest sets down a bill of lading for farm machinery. "The crates are at the pad. The Federation calls it contraband, and the Federation is forty jumps off when the raiders come. Take them to {planet|the farms}. We pay better than the militia."`,
          `The oldest farmer: "Good. If customs ask, it's seed drills. They're loud ones."`,
          `The oldest farmer: "Then we wait on the militia, and we bury who we bury."`,
          `The rifles go out to the farms by wagon, under tarpaulins. Fallow finds you afterwards. She isn't angry, only tired. "So every farm has a gun and no farm has a militia. I hope they were right." She rubs her eyes. "Now there's a foreign warship counting those rifles from orbit, and somebody had better see it off."`),
        ST('Powder and Shot',
          `A delegation from the outer colonies is waiting by your ship, and it has brought a lawyer, who is also its blacksmith. "We'd sooner be armed than protected. Protected is what we were last year." He hands you a manifest that says ploughshares. "The cargo's illegal on every lane between here and {planet|home}. We know that, and we're paying for it."`,
          `The blacksmith: "Good. If anybody asks, they're ploughshares. We can always beat them back into some."`,
          `The blacksmith: "Then we hope the militia outlasts the pirate. It didn't last time."`,
          `The crates are opened in a barn with the doors shut. Fallow, afterwards: "Well, they're armed. They're also drilling in the square with live powder, and badly." She rubs her eyes. "And there's a warship overhead counting them. This wants finishing, and you started it."`),
      ] },
      { a: [
        ST('The Open Road',
          `Fallow is smiling, which takes some getting used to. "The first harvest convoy in six years. Grain, wool, and every farmer who can get away, bound for market at {planet|the market world}. They asked for you by name, though they couldn't say the ship's." She straightens her sash. "See them home. I'd like one thing this year to go the way it ought."`,
          `Fallow: "Fly slow. Half those haulers are held together with baling wire."`,
          `Fallow: "They'll wait for you a while. Farmers are good at waiting, up to a point."`,
          `The convoy comes in to bells. Fallow reads the charter aloud from the back of a seed invoice, because it was the only paper to hand. "The Free Colonies name you Free Trader. Our pads are yours, our prices are fair, and you help with the harvest." She shakes your hand hard enough to hurt.`),
        ST('Market Day',
          `Fallow has a sailing order for a convoy, which is new for her. "For the first time in years the outer worlds have something to sell. Nine freighters, every one overloaded, for market at {planet|the market world}." She taps the plan. "They've put you at the front and the cheese at the back. Ha! See them in, and we'll say no more about the cheese."`,
          `Fallow: "Go slowly. Those ships haven't been past their own moon in ten years."`,
          `Fallow: "Market won't wait for you, and nor will the cheese."`,
          `Market day goes on for three, and the outer worlds sell everything they brought, cheese included. Fallow reads you the charter in the street. "Free Trader. Our pads, our prices and our harvest suppers. You're family now, pet, and that mostly means you'll be asked to do things."`),
      ], b: [
        ST('The Armed Road',
          `Fallow isn't smiling. "You armed the farms, and it's done. Now {name|a foreign warship} has taken to sitting over them at {system|the farm system}, counting rifles and frightening the children." She leans in. "The assembly can't be seen to shoot at a foreign flag. You aren't the assembly. You started this, and I'm asking you to finish it."`,
          `Fallow: "Make it stop. I don't much care how. I'll be at home, knowing nothing about it."`,
          `Fallow: "Then it sits there, and one day a farmer with one of your rifles takes a shot at it."`,
          `The warship is gone, and no one in the Colonies admits to knowing anything about it. Fallow hands you a charter written on a seed invoice. "Free Trader. The assembly voted it, nine to eight. The eight think you're a menace, and so do the nine." She folds her arms. "You're our menace, though."`),
        ST('The Watcher',
          `Fallow shuts the door behind her. "A warship, {name|a foreign one}, has taken to counting the colonies' new guns from orbit at {system|the outer system}. It writes everything down, and sooner or later it sends the list home." She doesn't sit. "I can't ask the militia. I can mention it to the captain who sold us the guns, and then go and be seen in church."`,
          `Fallow: "Make the counting difficult. I don't want to know how difficult."`,
          `Fallow: "Then the list goes home, and we see who comes to read it."`,
          `There is nothing over the outer worlds now but weather. Fallow slides a charter across the table, written on a seed invoice. "Free Trader. The assembly argued till dawn and the vote was tied, so I broke it." She almost smiles. "Now. Don't make me sorry before harvest."`),
      ] },
    ] },

  aur: { contact: 'Legate Tiberine Vantis, of the Court',
    intro: `An Aurelian Legate in red and gold has looked at you twice across the lounge. She is working out who sent you.`,
    finale: `The Gilded Court is finished. The Empire confers its Imperial Writ: better terms in its ports, and its restricted gear.`,
    dilemma: [
      { text: `A relic-thief preaches on the Rim that the relics came through the Rift. Silence him for the Court, or carry his relics out to foreign collectors for a share.`,
        a: `Loyal. The Court is satisfied, and asks you to be its sword against a foreign warship.`,
        b: `Pays more, and relics are contraband in Aurelian space. The Empire thinks much less of you and {toName|the buyers' government} a little more. The string ends with a rescue the Court must not hear of.` },
      { text: `A forger is selling false relics as true. Bring the Court his ship, or carry his one crate of real ones out to foreign collectors for a third.`,
        a: `Loyal. The Court is content, and asks you to remove a foreign warship from its border.`,
        b: `Pays more, and relics are contraband in Aurelian space. The Empire thinks much less of you and {toName|the buyers' government} a little more. The string ends with four apprentices to be reached before the Court's hunters.` },
    ],
    steps: [
      { x: [
        ST('An Audience',
          `After an hour the Legate comes to your table herself. "Tiberine Vantis. Who sent you? Somebody did. Listen, I whistle on every 's', so you may get the smiling over with now." She nods toward a thin young man with a great deal of luggage. "A minor courtier, for {planet|the provincial court}. Carry him. The Court doesn't hire strangers, and I am judged on the ones I choose."`,
          `Vantis: "He'll complain the whole way. Let him. It's what he reports afterwards that matters to me."`,
          `Vantis: "Then I was wrong to cross the room. The Court has waited nine reigns and can wait for another captain."`,
          `The courtier disembarks without thanks and counts his luggage on the pad. A card arrives from Vantis on heavy paper: "He reports that you were tolerable, which from him is praise. The Archon has seen the report. I may have another use for you, outsider."`),
        ST('The Petitioner',
          `The Legate crosses the lounge to you. "Tiberine Vantis. Before anything else, who sent you? No one? We'll see." She indicates an older man standing apart, moving his lips. "A provincial governor, travelling to Court to beg. It would shame him to arrive in a Court vessel and be refused. Carry him to {planet|the Court}. You'll hear him practise his petition, and you will repeat none of it."`,
          `Vantis: "He'll ask what you think of his speech. Trust me on this, you think nothing of it."`,
          `Vantis: "Then he goes by the public packet, and everyone sees him arrive."`,
          `The governor goes up the long stair alone, still rehearsing. Vantis's card: "He was refused, kindly. He says you were discreet. The Court values that above competence, and you seem to have some of each. I have said so to the Archon, in writing."`),
      ] },
      { x: [
        ST('Tithe Ship',
          `Vantis receives you standing. "The tithe for the border temples: oil, gold leaf and lamp-wicks, for {planet|the border temple}. It arrives whole, and it arrives on the day." She gives you a sealed tally. "Outsiders aren't usually trusted with it. The usual carrier disgraced himself, and I put your name forward. Listen, the Archon reads every name I put forward."`,
          `Vantis: "Count nothing, open nothing, and be early. I shall be asked about it if you are not."`,
          `Vantis: "Then the temples wait, and I explain to the Archon why I named you."`,
          `The temple's steward checks the seals with a glass and finds them intact. Vantis's card: "Whole, and on the day. The Court has noted it, and it has noted that I chose you. I'm told there may be a medal in such things, in time."`),
        ST('Festival Wine',
          `Vantis receives you beside a row of sealed amphorae. "The Court's own vintage, for the temple feast at {planet|the border temple}. The feast is held once in a reign and it isn't held late." She looks at your ship through the window. "It goes in your hold because no pirate would think to look there. Somebody suggested that to me. I'd like to know why they did."`,
          `Vantis: "Don't open one. I'd be the one to answer for it."`,
          `Vantis: "Then the feast is held dry, and it is remembered who arranged the carriage."`,
          `The amphorae are carried up by forty stewards. One is opened, tasted and passed. Vantis's card: "Arrived, on the day. A cup was poured for the carrier and set aside, as custom requires. You may not drink it. I drank mine, and I was glad of it."`),
      ] },
      { a: [
        ST('The Heretic (for the Court)',
          `Vantis has sent her attendants out. "A relic-thief is preaching on the Rim, at {system|a lawless system}. He goes by {name|a prophet's name}, and he tells people our relics came through the Rift and belong to whoever can carry them." She keeps her voice level. "The Court wants him silenced. The Archon wants it most of all. He'll try to buy you. Thieves do, and I shall hear of it if he succeeds."`,
          `Vantis: "Silence him. It needn't be quick, only certain."`,
          `Vantis: "Then he goes on preaching, and the Archon asks me why."`,
          `The preaching has stopped. Vantis hears the news standing very still. "The Court is satisfied. It doesn't say so, so I say it." She trims a lamp. "Listen. A foreign warship has been presuming on our border, and the Court asks one more thing of you."`),
        ST('The Forger (for the Court)',
          `Vantis has a relic on the table, a lamp, finely made. She knocks it to the floor and it rings like tin. "False. Somebody at {system|a lawless system} sells these as true, under the name {name|of a dealer}. Each one cheapens every real lamp we keep." She doesn't look at the pieces. "The Court wants his ship. He'll offer you a share. Trust me on this, I'll know if you take it."`,
          `Vantis: "Bring the Court his ship, in as many pieces as you find convenient."`,
          `Vantis: "Then he prospers, and I am asked how."`,
          `The forger's ship is delivered in pieces. Vantis nods once. "The Court is content. It also observes that a foreign warship has been seen where the Court says none may be. You've a talent for this, outsider. One more."`),
      ], b: [
        ST('The Heretic (for a price)',
          `The heretic's agent finds you in the outsiders' quarter: a soft-spoken woman with a crate. "He isn't preaching. He's selling. These are relics, true ones, and collectors abroad pay a great deal." She names your share, and it is a great deal. "Carry them out to {planet|the buyers}. The Court will call it sacrilege. The Court says that of anything it can't keep a list of."`,
          `The agent: "Wrap them warm. They're older than the Empire and they break more easily."`,
          `The agent: "Then you'll hunt him for the Court. Give him my apologies first, would you?"`,
          `The collectors pay in full and ask no questions. One piece, you notice, is a ship's fuel gauge. Vantis's card finds you all the same: "The thief is taken. His crew are not, and the Court is looking for them. Listen. I find I would rather you reached them first, and I can't write down why."`),
        ST('The Forger (for a share)',
          `The forger receives you in a workshop full of lamps, every one perfect. "They're false, of course, all but this crate." He lifts a lid. The lamps inside are plain, old and faintly warm. "These are real. I couldn't copy them, because I can't tell what they're made of. Collectors abroad won't ask. Carry the crate to {planet|the buyers}, for a third."`,
          `The forger: "A pleasure. If the Court asks, I never met you. I've a signed statement saying so. I signed it for you."`,
          `The forger: "A captain of principle. I'll make a note of it, in several hands."`,
          `The collectors pay without blinking, and the real lamps go into private vaults, still warm. Vantis's card finds you anyway: "The forger is taken. His apprentices are adrift and hunted. They are children, with a gift for old metal. I'd take it as a kindness if you reached them before the Court does."`),
      ] },
      { a: [
        ST('Sword of the Court',
          `Vantis offers you a chair. "A certain vessel, {name|a foreign warship}, has crossed the line at {system|the border} once too often. The Court's own ships can't answer it, because that would be a war." She folds her hands. "An outsider's guns are only an incident. Listen, the Archon asked for you by registry. I didn't suggest it, and I don't know who did."`,
          `Vantis: "Be decisive. If it limps home, I am the one who answers for it."`,
          `Vantis: "Then I shall tell the Archon the outsider declined, and I'd rather not."`,
          `The border is quiet, and officially the Court noticed nothing. Vantis presents the Imperial Writ on gold leaf, across both palms. "A lamp has been lit in your name, in a hall you won't see. Don't thank me. I was given a ribbon for choosing you, and I mean to keep it."`),
        ST('The Court\'s Displeasure',
          `Vantis has a chart with a single mark on it in red. "A vessel, {name|a foreign warship}, has been seen at {system|the border}, where the Court says no foreign warship may be. So the chart is wrong." She hands you the pen. "Correct it. The Court's ships can't, because then the Court must admit it was looking. The Archon reads this file himself."`,
          `Vantis: "Thoroughly, please. I don't want to bring him this chart a second time."`,
          `Vantis: "Then the chart stays wrong, and I remember who wouldn't mend it."`,
          `The chart is correct again. Vantis lays the Imperial Writ before you, gold leaf on black. "A lamp burns in your name tonight, though you won't see it. Outsiders ask what the honour's worth. It's worth being asked again, and it has kept the Archon off my back for a season."`),
      ], b: [
        ST('The Last Reliquary',
          `Vantis meets you in a side court, without her silk. "The thief was taken. His crew weren't. Their ship is dying near {system|the dark systems}, and the Court's hunters are a day behind." She is speaking quickly. "They're thieves. They're also the only people alive who've read what is written inside a reliquary. Pull them off before the Court finds them. I wasn't here, and no one sent me."`,
          `Vantis: "Go. And whatever they tell you about the relics, I'd very much like to hear it."`,
          `Vantis: "Then the hunters find them, and what they know goes into a furnace."`,
          `The thief's crew come aboard carrying rubbings, sketches and one cracked lamp. Their leader says only: "Every relic has a registry mark, and it isn't Aurelian. It's older." Vantis sends the Imperial Writ by an unmarked steward, with no card, only a trimmed lamp-wick. You take it for thanks.`),
        ST('Sanctuary',
          `Vantis comes to you veiled. "The forger's apprentices are adrift near {system|the dark systems}. There are four of them, and the eldest is sixteen. The Court is hunting them for what their master did." She takes a long breath. "They can tell true metal from false by touch, and no one taught them. I've a son about that age. Reach them first."`,
          `Vantis: "Take them somewhere the Court's lamps don't reach. You'll know such places better than I do."`,
          `Vantis: "Then the hunters will be thorough. They always are."`,
          `Four children come aboard, and the youngest lays a hand on your hull and says, puzzled, "This one's true as well." Vantis's Writ arrives by an unmarked steward. Folded inside, in her own hand: "Ask the child what she meant. Then tell no one, and don't tell me."`),
      ] },
    ] },

  none: { contact: 'Underwriter Greer Hythe, Harbour Guild',
    intro: `A woman in dark green has been reading your registry at the bar, with her hat on the stool beside her. She has a contract with her.`,
    finale: `The Open Ledger is finished. The Harbour Guild sets its seal on your papers: better terms on every free pad.`,
    dilemma: [
      { text: `A mining port is on strike against the Harbour Guild, and a raider is feeding on the stoppage. Clear the raider for the Guild, or carry the miners their strike fund, with rifles under it.`,
        a: `Loyal. The ore moves, the strike breaks, and the string ends with the Guild's ore convoy.`,
        b: `Pays more, and the rifles are contraband. The Guild marks you down and the Colonies, who like a strike, think better of you. The string ends against the Guild's hired gun.` },
      { text: `Someone is charging ships to pass a harbour beacon. Remove the collector for the Guild, or carry the beacon's unpaid keepers their arrears and the means to hold the tower.`,
        a: `Loyal. The beacon is the Guild's again, and the string ends leading a month of freighters out.`,
        b: `Pays more, and the cargo is contraband. The Guild marks you down and the Colonies think better of you. The string ends against the Guild's receiver.` },
    ],
    steps: [
      { x: [
        ST('Escrow',
          `The underwriter reads your registry before she sits. "Greer Hythe, Harbour Guild. Two harbourmasters have agreed a sale and neither will pay first. So it's a strongbox in escrow, carried to {planet|the other port} by somebody both of them distrust the same amount." She slides over a long contract. "That's you, kid. I mean, it's a compliment, in underwriting. Clause nine covers what happens if you open it."`,
          `Hythe: "Initial each page. Don't rush, I never do. The fee's two percent of the box."`,
          `Hythe: "No? Then you're honest or you're expensive, and I'll find out which."`,
          `Two harbourmasters open the strongbox with a key each, watching each other's hands, and it's all there. Hythe's note: "Delivered intact. Both parties now distrust you less than each other. That's what we call a credit rating. It's a joke, and it's also true."`),
        ST('Dead Letters',
          `The underwriter has a mail sack on the stool beside her hat. "Greer Hythe, Harbour Guild. Forty years of undeliverable letters. The charter says the Guild must deliver them. It doesn't say by when, and no one before me bothered." She pushes the sack toward you. "To the dead-letter office at {planet|the far port}. I mean, I want to see whether you can be trusted with something worth nothing."`,
          `Hythe: "Don't read them. Some are love letters. They're all overdue, which is my joke about it."`,
          `Hythe: "They've waited forty years. They'll wait until you change your mind, kid."`,
          `The dead-letter clerk takes the sack in both arms. Hythe's note: "Delivered. One of those letters turned out to be a deed, and the Guild now owns a moon. That's why we test people on the worthless things. I mean, I didn't know about the moon."`),
      ] },
      { x: [
        ST('Bad Debt',
          `Hythe opens a ledger at a page with a red margin, one hand at the back of her neck. "{name|A certain captain} borrowed from the Guild at eleven percent, bought guns with it and stopped answering letters. I approved the loan. I mean, I approve most of them." She caps her pen. "The debtor's at {system|a system off the lanes}, raiding our own members. I'd like the account closed."`,
          `Hythe: "Bring proof of settlement. The form calls it 'collateral, recovered or otherwise'."`,
          `Hythe: "Then the interest compounds, and so does what the board thinks of my judgement."`,
          `Hythe rules a double line under the account. "Closed. The collateral's a write-off, but the board has stopped asking about it." She looks up. "You collect well, kid. There's a harder account, with people on both sides of it, and I don't like either answer."`),
        ST('The Assessor',
          `Hythe turns a salvage report round so you can read it. "{name|A licensed assessor}. He values wrecks for the Guild, out of {system|a system off the lanes}. Lately the wrecks are valued before they're wrecked." She squares the report. "I mean, I signed his licence. The Guild doesn't mind profit. It minds paying out on ships that didn't need to sink. Close that office."`,
          `Hythe: "His licence is revoked as of now, and you're the notice. Quick as you like."`,
          `Hythe: "Then ships go on being valued to death, and I go on signing the claims."`,
          `Hythe stamps the assessor's file CANCELLED. "Neat work, his. Dishonest, but neat. I mean, I'll miss reading it." She looks at you. "There's a dispute over a beacon. Both sides are in the right, and that's the kind that costs the most."`),
      ] },
      { a: [
        ST('The Strike (for the Guild)',
          `Hythe has two files and opens one. "A mining port. The miners are out. A raider, {name|an opportunist}, has noticed, and sits on the approaches at {system|the mining system} taking what ore still ships." She pushes a warrant over. "Remove the raider, the ore moves, the strike loses its hold, and the Guild's whole. The second file will find you by itself. I mean, it has a delegation."`,
          `Hythe: "Good. The Guild pays on proof, in full, within the day."`,
          `Hythe: "Then the ore sits, and both sides go hungry at their own speed."`,
          `The approaches are clear, and the first ore barge lifts within the hour. Hythe pays to the credit. "The strike's over. The miners went back for a tenth less than they asked." She doesn't pretend to be pleased. "I'd have given them the tenth. The ore convoy sails next, and it wants an escort."`),
        ST('The Light Dues (for the Guild)',
          `Hythe lays out two files and opens the first. "The harbour beacon at {system|a free system}. Somebody calling himself {name|the collector} is charging every ship to pass it. Light dues. The Guild charges those already." A warrant. "Remove the collector and the beacon's ours again. That's the simple account. The other one's been writing me letters, kid, and they're good letters."`,
          `Hythe: "On proof, as ever. The Guild can't pay on a rumour, much as I'd like to."`,
          `Hythe: "Then ships pay twice and complain to me, and I forward the complaints to you."`,
          `The dues stop and the backed-up freighters begin to move. Hythe pays to the credit. "The beacon's keepers have been dismissed. They were owed a year's wages and they're still owed it." She shuts the file harder than she needs to. "The convoy sails. Lead it out."`),
      ], b: [
        ST('The Strike (for the miners)',
          `Four miners are waiting at your ramp, still in their lamp helmets. "The raider's the Guild's excuse. 'No convoy, no wages.' We've a strike fund, two years of it, at a bank that won't ship to us." The eldest sets down a crate. "The fund's under the top layer, and under that are rifles. Carry both to {planet|the mines}. The Guild will mark you down. We'll not forget it."`,
          `The eldest miner: "Thank you. If Hythe asks, say it was a business decision. She's all right, for the Guild."`,
          `The eldest miner: "Then we go back down the pit with nothing. We've done it before."`,
          `The strike fund is counted out in the union hall by lamplight, and the rifles go under the floor. Hythe's note comes the same night: "A business decision, I'm told. I mean, I'd have done it. The Guild has hired a privateer to reopen the mine, and I'm telling you because sailings have to be posted."`),
        ST('The Light Dues (for the keepers)',
          `An old man in a keeper's oilskin is sitting on your ramp. "We're the collectors. There's six of us. The Guild hasn't paid the beacon crew in a year, so we charge for the light ourselves." He pats a sea-chest. "That's our arrears, raised by friends, and under them something to hold the tower with. Carry it to {planet|the beacon}. The Guild won't like you for it."`,
          `The old keeper: "Good. We'll leave the light on for you, same as always."`,
          `The old keeper: "Then we hold it with boathooks. It's been done."`,
          `The chest goes up the tower stair on six old backs, and the light doesn't falter. Hythe's note: "The keepers have been paid by somebody, I hear. I mean, good. The Guild is sending a receiver to repossess the beacon, and I'm telling you because the charter says sailings must be posted."`),
      ] },
      { a: [
        ST('Paid in Full',
          `Hythe has the seal on the table already, in its box. "The ore convoy. Six barges, a season's output, for the smelters at {planet|the smelter port}. Every raider within ten jumps has read the sailing notice, because the charter made us post it." She shuts the box. "See it in and the Guild seals your papers. Lose it and we read clause nine together, slowly."`,
          `Hythe: "Six out and six in, kid. I've insured all six, so I'm fond of them."`,
          `Hythe: "The ore will keep. Don't hurry on my account, I never do."`,
          `Six barges come in, and Hythe counts them herself from the tower. She presses the seal into the wax on your papers. "Guild Seal. Every free pad honours it. It promises nothing in writing and opens nearly everything." She blows on the wax. "Don't lend it to anyone. I mean it."`),
        ST('Fair Passage',
          `Hythe has the seal box out. "Fourteen freighters have sat behind that beacon for a month, and every master has written to me. They sail for {planet|open harbour} at dawn." She slides the convoy order over. "Lead them out past every raider who reads the shipping news. Bring them all in and the Guild seals your papers."`,
          `Hythe: "Fourteen. I've their names, their tonnage and their letters. Don't lose one."`,
          `Hythe: "Then they keep writing to me, and I give them your address."`,
          `Fourteen freighters in, and fourteen receipts. Hythe presses the Guild Seal into your papers and holds it while the wax sets. "There. Every free harbour honours it, and most will even be pleasant about it. I mean, I'm pleased. I underwrote the lot."`),
      ], b: [
        ST('Collective Bargaining',
          `The miners' delegate has come up from the pit to find you. "The Guild has hired a privateer, {name|a professional}, to 'restore access'. He's at {system|the mining system} now, waiting for the word." She is very calm. "We've your rifles, and we'd sooner not need them against a warship. You could have a word with him first, the kind you're good at."`,
          `The delegate: "Thank you. We'll tell the Guild he resigned."`,
          `The delegate: "Then it's rifles against a corsair. We've had worse odds, though not often."`,
          `The privateer doesn't report for work. Hythe comes to the mine herself, signs the miners' terms, then turns to you with the seal box. "The board has costed you, kid. You're cheaper inside than out." She seals your papers. "I mean, I argued for it. Don't tell them I enjoyed it."`),
        ST('The Receiver',
          `The old keeper has climbed down from his tower to tell you. "The Guild's sent a receiver, {name|a hard man}, with a warship and a writ, to {system|the beacon}. He means to put us out and the light under contract." He looks at his hands. "We've what you brought us. We're six old men. Turn him away before it comes to that."`,
          `The old keeper: "We'll keep the lamp lit and the kettle on."`,
          `The old keeper: "Then it comes to that. Mind the rocks on your way out, the light may be busy."`,
          `The receiver's writ is never served. Hythe comes out to the beacon herself, climbs the stair and pays six keepers a year's arrears in cash. Then she turns to you with the seal. "You've cost the Guild a beacon. It'd cost more to have you against us. Hold still, kid, the wax is hot."`),
      ] },
    ] },

  pir: { contact: 'Orla Rusk, quartermaster to the Table',
    intro: `The haven's quartermaster has stopped counting shares and started drawing your ship in a book. On the Rim that is an invitation.`,
    finale: `The Brethren's Table is finished. You hold the Black Ticket: a seat at the Table, and haven prices everywhere.`,
    dilemma: [
      { text: `Jory Tarn sat at the Table nine years, took a pardon and is selling the havens. Sink him for the Table, or carry him to a lawful port and take the law's thanks.`,
        a: `Loyal. The Table is avenged, and the law's flagship comes for the haven: one more fight, a rank harder.`,
        b: `Pays more. {toName|The law} thinks much better of you and the Rim much worse. The string ends with a prisoner exchange only you can lead.` },
      { text: `Sister Vane sold the havens' approaches and sails under a lawful flag. Sink her for the Table, or carry her to a lawful port before anyone checks her charts.`,
        a: `Loyal. The Table is satisfied, and a lawful warship comes up the approach: one more fight, a rank harder.`,
        b: `Pays more. {toName|The law} thinks much better of you and the Rim much worse. The string ends with a parley only you can walk across.` },
    ],
    steps: [
      { x: [
        ST('A Gift for the Table',
          `The quartermaster has a cask at her feet and a boot on the cask, and she nods the whole time you talk. "ORLA RUSK. I keep the Table's shares. You paid your way in, so you're a customer. This makes you a friend." She rolls the cask toward you. "Dreamleaf, for the captains' table at {planet|the next haven}. Every patrol between here and there would like to find it."`,
          `Rusk: "Good! Don't sample it, the captains count the leaves. Honest, they do."`,
          `Rusk: "Suit yourself. The Table only deals cards to people who put something in."`,
          `The cask is opened at the long table and found untouched, which takes the captains some time to be sure of. Rusk raises a cup to you. "You carried for the Table and you didn't steal from it. Plenty manage the first and not the second. Ha!"`),
        ST('The Dowry',
          `The quartermaster is tying ribbon round a cask, badly. "ORLA RUSK, for the Table. There's a wedding at {planet|the next haven}: two crews, one feud, and a bride whose portion is paid in Dreamleaf." She hands you the cask and a sprig of something green. "Get it past the patrols and you can stay for the dancing. Lose it and the feud's back on, with you in the middle."`,
          `Rusk: "Wear the sprig, pet. It means you're a guest, and no one stabs a guest before the cake."`,
          `Rusk: "No? Then somebody uglier carries it, and the bride's disappointed."`,
          `The dowry is counted, the oldest captain present marries the couple, and the dancing damages two ships. Rusk finds you under a table and sits down there to draw you. "You carried well. The Table noticed. I mean the ones who can still see straight. Ha!"`),
      ] },
      { x: [
        ST('Man Overboard',
          `Rusk is chalking names on the wall. "A patrol caught one of ours near {system|the dead lanes}, shot out her drive and left the crew adrift. The law calls that mercy." She puts the chalk down. "The Table doesn't leave its own out there. My brother's in one of their jails, so I know how long they leave you. Go and get them, and take rum."`,
          `Rusk: "Quick, then. They've had long enough to think about their lives."`,
          `Rusk: "Then their names stay on the wall, and yours goes under them in small letters."`,
          `The crew come aboard thin and sober, which wears off by the first haven. Rusk wipes their names off the wall with her sleeve. "The Table owes you a crew, and we pay those debts before the money ones. Now. There's a friend of ours who's stopped being one."`),
        ST('Marooned',
          `Rusk is laughing, loudly. "A patrol took one of ours and the officer thought he was funny. Put the whole crew off on a dead hulk near {system|the dead lanes} with a deck of cards and one bottle." She stops laughing. "That was twelve days ago. Fetch them home. We've got the officer's name already."`,
          `Rusk: "Hurry up. They'll have finished the bottle by now, and they cheat at cards."`,
          `Rusk: "Then they sit there. I'll remember who wouldn't go, and I don't forget."`,
          `The crew are found alive and gaunt, four hundred hands into a card game they insist on finishing aboard. Rusk: "The Table owes you. Typical of that lot, they'd rather finish the game than eat. Now, we've a harder matter: a navigator who sold our front door."`),
      ] },
      { a: [
        ST('The Turncoat (for the Table)',
          `Rusk isn't laughing today, and she isn't nodding. "JORY TARN. Sat at this table nine years. Took a pardon last month and a commission with it. He's {name|a lawful warship} now, and he's selling them one haven at a time, from {system|a patrolled system}." She drives a knife into the table. "The Table wants him sunk. He'll send word to you first. He always did talk too much."`,
          `Rusk: "Sink him. If he says anything fine at the end, don't tell me. I liked him."`,
          `Rusk: "Then another haven burns while you think, and we've not many left."`,
          `Tarn's ship goes down with her new colours flying. Rusk pours two cups and empties one on the floor. "That's for what he was." She drinks the other. "He'd already given them this haven's approach, and their flagship's on its way. One long night, pet, and then the Table makes you one of its own."`),
        ST('The Chart-seller (silence her)',
          `Rusk unrolls a chart of the haven's approaches and sets a lamp on each corner. "Sister Vane drew this. Best navigator the Rim ever had, and I've drawn her ship a dozen times. She sold it to the law and sails with them now: {name|a warship of theirs}, at {system|a patrolled system}." Her voice has gone flat. "The Table wants the charts sunk and her with them. She'll try to reach you first."`,
          `Rusk: "Sink the ship. The charts are in her head, so it comes to the same."`,
          `Rusk: "Then they learn the approach, and we may as well leave the door open."`,
          `The warship is gone, and the best navigator on the Rim with it. Rusk rolls up the chart. "They had a copy already. Something's coming up the approach to see if it's true." She weighs the roll in her hand. "Meet it for us, and you've a chair here for life."`),
      ], b: [
        ST('The Turncoat (for the reward)',
          `Tarn's message comes by a child with a folded note, and you meet him on a dead pier. He looks ten years older than his poster. "I'm finished with both. The Navy wants more havens and the Table wants my head. I've a pardon and nowhere to use it." He holds out a purse. "Carry me to {planet|a lawful port}, quietly. The law will thank you and Rusk won't. I'm sorry about that."`,
          `Tarn: "Thank you. Tell Rusk I never gave them this haven. It won't help, but it's true."`,
          `Tarn: "Then you'll come for me with guns. Fair enough. Be quick about it, I taught half of them."`,
          `Tarn walks into a customs hall with his pardon held out in front of him. Rusk's message is waiting at your next port: "SO YOU CARRIED HIM. The Table isn't pleased, and the Table needs you anyway. Both flags will talk to you now. Typical. We hate how useful that is."`),
        ST('The Chart-seller (deliver her)',
          `Sister Vane finds you before you've looked for her. "I sold them the wrong charts. There's a reef where I drew the channel. In a month a frigate will find it, and then both sides want me dead." She seems pleased with herself. "I've the money they paid me. Half's yours if you carry me to {planet|a lawful port} before anybody checks my sums."`,
          `Vane: "Good. Take the long way round. I drew the short way, and I wouldn't trust it."`,
          `Vane: "A pity. Then you'll be coming to sink me. Mind the reef when you do."`,
          `Vane goes ashore whistling, with a new name and the Navy's money. Rusk's message catches you up: "YOU CARRIED HER. We ought to gut you. Then a frigate ran onto the reef she drew, so the Table doesn't know what to think, and it's sent for whoever both sides will speak to."`),
      ] },
      { a: [
        ST('The Long Night',
          `The haven is dark, with the lamps doused and the ships fuelled. Rusk has a cutlass on. "Their flagship makes {system|the approach} tonight on Tarn's charts: {name|a heavy ship}. Sink it there and the charts go down with it." She grips your arm. "Every crew here will be behind you. A fair way behind, honest, they're pirates. They'll cheer, though."`,
          `Rusk: "Go on, then. Give them a long night."`,
          `Rusk: "Then we scatter and start again somewhere worse. We've done that before."`,
          `Morning, and the haven is still there. Rusk slaps a black card on the table in front of you, hand-printed and a little crooked. "The Black Ticket. A seat at the Table. Havens open, prices drop, and no one asks your surname." She grins. "The chair's stolen. Everything here is. Sit down, I want to draw you in it."`),
        ST('Unwelcome Guests',
          `The haven is quiet, every ship cold and every crew awake. Rusk points up the channel. "Something's working in along Vane's chart, at {system|the approach}: {name|a warship}. If it gets home, the next visit's a fleet." She hands you a cup for luck and takes it back before you can drink. "Meet it for us, pet, and be loud about it. We'll be right behind you. A long way behind."`,
          `Rusk: "Give them our regards, all of them at once. Ha!"`,
          `Rusk: "Then we run, and the Table sits somewhere colder. Again."`,
          `Nothing goes home to report. Rusk deals you a black card across the long table. "The Black Ticket. A seat, a share and a say, though no one here listens to anybody." The captains bang their cups. "Sit down. The chair's stolen, and so's the table."`),
      ], b: [
        ST('Both Flags',
          `Rusk won't look at you, and gives you the job anyway. "The law holds forty of ours, my brother with them. We hold a dozen of theirs, and one's a magistrate the haven's got fond of. An exchange, in convoy, to {planet|the line}." She spits. "Neither side trusts the other to turn up unarmed. Both of them trust you. Typical. Walk them across."`,
          `Rusk: "Bring ours home. Bring theirs home too, I suppose. The magistrate wants his hat back."`,
          `Rusk: "Then they rot, on both sides, and you're no use to anyone."`,
          `Forty go one way and a dozen the other, and not a shot is fired. The magistrate shakes hands with his jailers. Rusk drops a black card on your table. "The Black Ticket. You sold out a brother of ours and brought forty home, mine among them. The Table voted, and I'm not telling you the count." She leaves the bottle.`),
        ST('Parley',
          `Rusk reads the terms off a scrap of paper held at arm's length. "They want their frigate's crew back off the reef. We want thirty of ours out of their hulks. A parley, in convoy, to {planet|the line}." She crumples it. "They won't send a navy ship and we won't send a pirate. That leaves the one captain neither of us can decide whether to hang."`,
          `Rusk: "Walk them over. Keep your hands where both sides can see them."`,
          `Rusk: "Then there's no one coming home, and I tell thirty families who was asked."`,
          `The exchange is made in silence, and both convoys go home full. Rusk pushes a black card across the table with one finger. "The Black Ticket. You cheated the Table and served it in the same month. I've known captains who managed less in a lifetime." She shrugs. "Sit down before we change our minds, pet."`),
      ] },
    ] },
};
// Used when a gov, step or branch has no scene of its own.
const STRING_FALLBACK = {
  offer: `There is work here for a captain {govShort|they} can trust. The terms are on the board.`,
  accept: `"Good. We'll be in touch."`,
  decline: `"As you like. It'll be offered again."`,
  done: `The job is done, and it has been noted where it counts.`,
};
export function stringMeta(gov) {
  const s = STRING_TEXT[gov]; if (!s) return null;
  return { contact: s.contact, intro: s.intro, finale: s.finale };
}
// gov: fed | reb | aur | none | pir.  step: 0..3 as indexed in STRINGS[gov].steps (after the sim's
// swap of the first two).  branch: null, or 'a' / 'b' (an option's `id` at step 2, its `need` at
// step 3).  telling: 0 = STRINGS, 1 = STRING_ALT.  ctx: { planet, system, name, to, foe }.
export function stringText(gov, step, branch, telling, ctx) {
  const c = derive({ gov, ...(ctx || {}) }), f = t => (t ? cap(fill(t, c)) : '');
  const s = STRING_TEXT[gov], st = s && s.steps[step], t = telling ? 1 : 0;
  const pair = st && (st[branch || 'x'] || st.x || st.a), e = pair && (pair[t] || pair[0]);
  const d = s && step === 2 && s.dilemma ? (s.dilemma[t] || s.dilemma[0]) : null;
  const src = e || STRING_FALLBACK;
  return { title: e ? e.title : '', offer: f(src.offer), accept: f(src.accept), decline: f(src.decline), done: f(src.done),
    dilemma: d ? f(d.text) : '', stakes: d ? f(d[branch === 'b' ? 'b' : 'a']) : '', found: !!e };
}

// ---------------------------------------------------------------------------------------- mean pirates
// ---------------------------------------------------------------------------------------- mean pirates
// Asked for with ctx.mood = 'mean' or ctx.mean = true. Cold, short and specific about what they will do.
// No jokes. `_` is anyone; the other keys are a trade (ctx.trade) or one of the six peoples (ctx.species).
mean('hail.tribute', {
  _: [
    `"Cut your drive. {amount|Pay}, or I open your hold to vacuum."`,
    `"{amount|Pay the toll}. If I have to ask again it comes out of your hull."`,
    `"You have one minute. {amount|The toll}, or we come aboard."`,
    `"Send {amount|the toll}. Then be gone before my gunners finish reloading."`,
    `"I've burned three haulers on this lane this month. {amount|Pay}."`,
    `"{amount|The toll}. Don't hail back unless it's to say it's sent."`,
    `"Drive off, shields down, and {amount|the toll} across. In that order."`,
    `"I don't want your cargo. I want {amount|the toll}, and I'll cut it out of you if I must."`,
    `"We've matched your course and we have your lock. {amount|Pay}."`,
    `"Pay {amount|the toll}, or your crew leaves by the lock, one at a time, until you do."`,
  ],
  boarder: [`"My boarders are in the pods already. {amount|The toll} keeps the pods shut."`, `"I've twenty with cutting gear. {amount|Pay}, or they start at your lock."`],
  gunner: [`"I have a firing solution on your reactor. {amount|Pay}."`, `"The first shot takes your drive and the second takes your bridge. {amount|The toll}."`],
  pilot: [`"You can't outrun me and you can't out-turn me. {amount|Pay}."`, `"I've sat on your stern since the beacon and you never saw me. {amount|The toll}."`],
  engineer: [`"I know that hull. I know where her coolant lines run. {amount|Pay}."`],
  surgeon: [`"I'm this ship's surgeon, and I'd sooner not be busy tonight. {amount|Pay}."`],
  quartermaster: [`"I've weighed your hold from here. The toll is {amount|what I say it is}, and I don't round it."`],
  navigator: [`"I plotted your course before you did. There's nowhere on it to run. {amount|Pay}."`],
  scavenger: [`"Pay {amount|the toll}, or I wait for the wreck and take all of it for nothing."`],
  preacher: [`"Everything you carry is owed. Today the debt is {amount|what I name}."`, `"Give {amount|what is asked} and go on lighter. Refuse and go into the dark."`],
  captain: [`"I don't raise my voice and I don't ask twice. {amount|The toll}."`, `"My crew does what I say, and so will you. {amount|Pay}."`],
  warlord: [`"This is my sky, and you breathe in it because I allow it. {amount|Pay}."`, `"I've ended fleets. You're one line in a ledger. {amount|The toll}."`],
  raptor: [`"The pack has your trail. Run if you like, we'd enjoy that. {amount|Pay}."`, `"We've tested your port side three times this week. It's weak. {amount|Pay}."`],
  insect: [`"It isn't personal. The nest needs {amount|a toll}, and you are where it comes from."`, `"We are twelve ships under one order, and none of us will turn aside. {amount|Pay}."`],
  crust: [`"I want {amount|the toll}, or I want your hull. I'd rather have the hull."`, `"I've measured your guns against mine. Mine are bigger. {amount|Pay}."`],
  avian: [`"Every ship in my flight is on you at once. {amount|Pay}."`, `"You fired on one of mine three seasons ago. We don't forget. {amount|Pay}, and it's still owed."`],
  lizard: [`"I dropped a whole cargo to catch you. {amount|The toll} makes that good."`, `"I can sit on your stern for a week without moving. {amount|Pay now}."`],
  jelly: [`"Our stings aren't meant. They happen. {amount|The toll} keeps us from drifting any closer."`, `"Look at my light. It isn't changing, so you know this is true. {amount|Pay}."`],
});
mean('call.taunt', {
  _: [
    `Take the drive first. I want them alive to pay.`,
    `Hole the bridge.`,
    `Aim for the lock and let the air out.`,
    `I'll have that hull stripped by nightfall.`,
    `Kill the escorts. Leave the big one for me.`,
    `No one reaches the boats.`,
    `Keep firing after they strike.`,
    `Burn it. I've no use for the crew.`,
  ],
  gunner: [`Reactor, then bridge, in that order.`],
  boarder: [`Pods away. Cut them out of it.`],
  pilot: [`I'm on your stern and I'm staying there.`],
  engineer: [`Their port coolant line. Cut it and watch.`],
  surgeon: [`I'll not be patching any of theirs.`],
  quartermaster: [`The cargo's worth more than they are. Mind the hold.`],
  navigator: [`Every way out of here goes past my guns.`],
  scavenger: [`Break her up. I'll sort the pieces after.`],
  preacher: [`Into the dark with all of you.`],
  captain: [`Finish it. I've another ship to stop today.`],
  warlord: [`All batteries. I want nothing left to salvage.`],
  raptor: [`It's running. All of you, after it.`, `Port side, where we tested. Go.`],
  crust: [`Don't hole the plating. I'm wearing that hull next.`, `I've measured them. They're smaller. Close in.`],
  insect: [`Hold the line. No one breaks formation for a kill.`],
  avian: [`All on the big one, together, from every side.`],
  lizard: [`Hold here. Let them come onto our ground.`],
});
mean('combat.taunt', [`"Take the drive first. I want them alive to pay."`, `"Hole the bridge."`, `"No one reaches the boats."`, `"Keep firing after they strike."`]);
mean('call.demand', {
  _: [
    `Strike now. I'll not offer it again.`,
    `Colours down. Then open your lock and stand back from it.`,
    `You've lost. Strike, and some of you live.`,
    `Shut your guns down or I burn the bridge.`,
    `Strike. Every minute you wait costs you a crewman.`,
    `I can finish this from here. Colours down.`,
  ],
  captain: [`I've taken forty ships. Thirty of them struck in time. Strike.`],
  preacher: [`Lay it down. The dark takes those who don't.`],
  surgeon: [`Strike, and I'll treat your wounded after mine.`],
});
mean('call.board', {
  _: [
    `Cutting through. Stand back from the lock.`,
    `Take the bridge first. Leave the hold sealed.`,
    `Anyone holding a weapon goes out the lock.`,
    `We're aboard. Lie down on the deck.`,
    `Boarders across. Take the captain alive.`,
  ],
  boarder: [`I'm first through. Don't be standing behind that hatch.`],
  engineer: [`Leave the reactor to me. Touch nothing in there.`],
  scavenger: [`Strip the bays first. The hull can wait.`],
  crust: [`Bays first, then the plating. Leave the cargo where it is.`],
  raptor: [`Whole pack through the one lock. Leader first.`],
});
mean('hail.surrender', [
  `"We strike. It won't be forgotten who made us."`,
  `"Colours down. Take the cargo. If you board us, some of you won't go back."`,
  `"You've won this one. I've your registry, and I've a long memory."`,
]);
mean('call.surrender', [`We strike. Remember this ship.`, `Colours down. This isn't finished.`, `Take it. I'll have it back.`]);
// ----------------------------------------------------------------------------------- meeting memory
// ctx.met = { n, how }: n is how often we have met before, how is what happened last time, from our side
// (paid, fought, fled, beaten, spared, helped; the rival also takes won). Keys: first, second, old, and each `how`.
// Named people first, then anyone of the role.
met('gib', 'hail.tribute', {
  second: [`"Short Straw again. Same lane, same toll: {amount|what it was}."`, `"We've met. It's {amount|the toll} this time, and I didn't pick the figure."`],
  old: [`"You again. I've told Mags we see too much of you. {amount|The toll}."`, `"I know your hull by now. {amount|The usual}, and I'll not waste your time with the speech."`, `"Third time, or fourth. It's {amount|the toll}, Cap, same as ever."`],
  paid: [`"You paid last time and it was no trouble. {amount|The toll}, and it can be no trouble again."`, `"She put the toll up because you paid so easily. I'm sorry. It's {amount|more} now."`],
  fought: [`"Last time you ran your guns out. Mags hasn't forgotten, and I've a new dent in my console. {amount|The toll}."`],
  fled: [`"You ran last time. Don't, I'm too tired to chase you. {amount|The toll}."`],
  spared: [`"You let us go last time. I told her we should leave you alone, and she said {amount|a toll} instead."`],
});
met('mags', 'hail.tribute', {
  second: [`"I know that ship. It's {amount|the toll} again."`],
  old: [`"You keep using my lane. See, that's a habit, and habits cost {amount|money}."`, `"Captain. Again. {amount|The toll}."`],
  paid: [`"You paid before. See, that's sensible, so do it again. {amount|The toll}."`],
  fought: [`"You shot at my ship last time. The toll's {amount|higher} for that."`],
  spared: [`"You had us last time and let us go. I don't know why. It's still {amount|the toll}."`],
});
met('nox', 'hail.tribute', {
  second: [`"IT'S YOU AGAIN. I'm sorry. It's {amount|the toll} again as well."`],
  old: [`"I remember your voice, I remember every voice. It's {amount|the toll}, as ordered."`],
  paid: [`"You paid last time and I didn't have to fire. Please do that again. {amount|The toll}."`],
  fought: [`"You fought us last time and I had to shoot. I'd rather not. {amount|The toll}, please."`],
});
met('sable', 'hail.tribute', {
  second: [`"Toll Bridge. We've done this before, so you know I leave the cargo. {amount|The toll}."`],
  old: [`"You again! Thing is, you're a third of my pension by now. {amount|The toll}."`, `"I know your face on the screen. {amount|The usual}, and my regards to your crew."`],
  paid: [`"You paid fair last time. Same again, {amount|the toll}, and same terms."`],
  fought: [`"You fought last time, and it cost us both. {amount|The toll} is cheaper than that was."`],
  spared: [`"You could've finished us last time. I've not forgotten, so it's half: {amount|the toll}."`],
});
met('kell', 'hail.tribute', {
  second: [`"A toll, {amount|as before}. Kell. We've met, and my price hasn't moved."`],
  old: [`"You're in chapter nine of my book by now. {amount|The toll}."`, `"Now. This is our fourth meeting by my count, and the toll is {amount|what it was}."`],
  paid: [`"You paid promptly last time. I noted it. {amount|The toll}, and I'll note it again."`],
  fought: [`"You marked my paint last time. It took two days to match. {amount|The toll}."`],
  fled: [`"You ran last time. I've put two more ships across the lane. {amount|The toll}."`],
});
met('dunn', 'hail.tribute', {
  second: [`"The King's toll again. {amount|The same}. I've your last entry in the book."`],
  old: [`"You're in the King's book a good many times now. {amount|The toll}."`, `"We know each other. It's {amount|the toll}, and it'll be {amount|the toll} next time."`],
  paid: [`"You paid last time and asked for no receipt. {amount|The toll}. The offer of a receipt stands."`],
  fought: [`"You fought the King's ships last time. Hesk has put your toll up to {amount|more}. I argued against it."`],
});
met('dagny', 'hail.tribute', {
  second: [`"You again. ... The beacons haven't moved, and nor has the toll. {amount|The same}."`],
  old: [`"I know your drive by its sound, what I can hear of it. ... {amount|The toll}."`],
  paid: [`"You paid and kept to the lane last time. ... Do the same and we'll have no quarrel. {amount|The toll}."`],
  fled: [`"You ran for the third beacon last time. ... Don't. {amount|The toll}."`],
});
met('gnox', 'hail.tribute', {
  second: [`"I've seen that hull before. You've changed the bays. {amount|The toll}."`],
  old: [`"You again. I've stopped telling you my joke, you've heard it. {amount|The toll}."`, `"I remember every ship I've stopped, and you more than most. {amount|The toll}."`],
  paid: [`"You paid last time without a word. Good. {amount|The toll}, and proceed."`],
  fought: [`"You fired on my ship last time. I was more interested than angry. {amount|The toll}."`],
});
met('pir.low', 'hail.tribute', {
  second: [`"We've stopped you before. You know how it goes: {amount|the toll}."`, `"You again. {amount|Same toll}."`],
  old: [`"This is getting regular. {amount|The toll}."`, `"We know your ship by sight now. {amount|The usual}."`],
  paid: [`"You paid last time. Do it again and we're gone. {amount|The toll}."`],
  fought: [`"You shot at us last time. It's {amount|more} now."`, `"We've mended what you broke. {amount|The toll}, and no guns this time."`],
  fled: [`"You ran last time. We've a faster ship now. {amount|The toll}."`],
  beaten: [`"We took you last time and we can again. {amount|The toll}."`],
  spared: [`"You let us go last time. We'll make it quick: {amount|the toll}."`],
});
met('pir.captain', 'hail.tribute', {
  second: [`"We've met on this lane before. The rate hasn't changed: {amount|the toll}."`],
  old: [`"You're a regular. I keep a regular's rate, and it's {amount|the toll}."`],
  paid: [`"You paid last time, and I kept my word. {amount|The toll}, on the same terms."`],
  fought: [`"You cost me a ship last time. {amount|The toll} has gone up to cover her."`],
  fled: [`"You ran from me once. I've closed the far jump point. {amount|The toll}."`],
  beaten: [`"You struck to me last time. Spare us both the fight. {amount|The toll}."`],
});
// patrols and customs
met('prynne', 'hail.inspect', {
  second: [`"Prynne, Customs. I've a note that I searched you before. I don't recall it, but it's in my hand."`],
  old: [`"You again. Well, I've stopped you so often I know which locker to start with."`, `"Prynne. I'd say we were old acquaintances, if I could remember being posted here that long."`],
  paid: [`"You paid your last fine at once, it says here. Thank you. Stand by for search all the same."`],
  fled: [`"My note says you ran from me last time. Please don't. I'm ill enough from the jump."`],
});
met('prynne', 'cast.inspector', {
  second: [`Inspector Prynne: "We've met. I have it written down, so it must be so."`],
  old: [`Inspector Prynne: "I keep finding notes about you in my own hand, and there are more of them than there should be."`, `Inspector Prynne: "You'd think I'd know your manifest by heart. Some days I feel I do."`],
});
met('tench', 'hail.inspect', {
  second: [`"Customs. I've had your hold open before, so I know where things get put."`],
  old: [`"Right. You again. I could search this ship with the lights off, and I'd prefer to."`],
  fled: [`"You ran last time and it went on my record, not yours. Cut your drive."`],
});
met('stroud', 'hail.inspect', {
  second: [`"I've stopped you before, I never forget a registry, so let's do it quicker this time."`],
  old: [`"You again, I mean, I'm starting to think you like being searched. Cut your drive."`],
  fled: [`"You ran from my cutter last time and I caught the blame for it, so hold position, please."`],
  helped: [`"You pulled a hauler out of trouble on my lane, I saw the report. I still have to look in your hold."`],
});
met('kettering', 'hail.fine', {
  second: [`"You again, friend. It's {amount|a fine}, and I've written it down properly this time."`],
  old: [`"Bless you, you're my most regular customer. It's {amount|a fine}."`],
  paid: [`"You paid up without fuss last time. It's {amount|a fine} today, and thank you in advance."`],
});
met('bale', 'hail.fine', {
  second: [`"We've met. You owed then and you owe now: {amount|a fine}."`],
  old: [`"I know your ship, mate. {amount|The fine}, same lane, same lights."`],
  paid: [`"You paid on the spot last time. Do that and we're finished in a minute. {amount|The fine}."`],
  helped: [`"You stood with my squadron once. I've not forgotten, but the fine's still {amount|owed}."`],
});
met('harrow', 'hail.inspect', {
  second: [`"Militia. I've been through your hold before. Open it."`],
  old: [`"You again. I'm too tired for surprises, so tell me now what I'll find."`],
  helped: [`"You fought beside my boats over the farms. I'll make this quick, but I do have to look."`],
  fled: [`"You ran last time, and I had to explain it to the Reeve. Cut your drive."`],
});
met('pike', 'hail.inspect', {
  old: [`"{ship|Freighter}, we're old friends by now. Open the hold."`],
  helped: [`"{ship|Freighter}, you did right by the farms once. I'll be quick about it."`],
});
met('fed.customs', 'hail.inspect', {
  second: [`"Customs. Our records show a previous search of this vessel. Stand by."`],
  old: [`"You're on the frequent list. Cut your drive and open the hold."`],
  paid: [`"Your last fine was paid in full. This is a fresh search. Stand by."`],
  fled: [`"This vessel evaded inspection before. Cut your drive now."`],
});
met('fed.patrol', 'hail.fine', {
  second: [`"Patrol. You've been fined on this lane before. It's {amount|a fine} today."`],
  paid: [`"You settled promptly last time. {amount|The fine}, please."`],
  fled: [`"You ran from a patrol last time, and that's in the figure: {amount|the fine}."`],
  helped: [`"You've helped this patrol before. It's noted. The fine is still {amount|owed}."`],
});
met('reb.militia', 'hail.inspect', {
  second: [`"Militia. We've looked in your hold before, and we're looking again."`],
  old: [`"You're through here often enough to know the drill. Open up."`],
  helped: [`"You've been a friend to the farms. We still check everybody."`],
});
// the rival, whoever the rival is this galaxy
met('rival', 'hail.duel', {
  second: [`"We've met once. I'd like to meet properly this time."`, `"Our second meeting. The stake's the same and so am I."`],
  old: [`"How many is this? I've lost count, and I don't lose count of much."`, `"You and I have done this often enough to skip the courtesies."`],
  beaten: [`"I beat you last time. I'd like to know whether it was luck."`, `"You struck to me last time. I've thought about that fight more than I meant to."`],
  won: [`"You beat me last time, and I've refitted since."`, `"I owe you a defeat from last time, and I've come to pay it."`],
  fled: [`"You declined me last time. I've raised the stake to make it worth your while."`],
});
// the one who got away, come back
met('nem_creditor', 'call.nemesis', {
  old: [`{name|An old enemy}: "That's three pages you fill now. I'd like to stop writing about you."`],
  spared: [`{name|An old enemy}: "You let me go. I've entered it as a debt, and I pay those too."`],
});
met('nem_kin', 'call.nemesis', {
  old: [`{name|An old enemy}: "The pack's smaller each time we meet. I've come anyway."`],
  spared: [`{name|An old enemy}: "You let me run last time. My sister wasn't given the choice."`],
});
// merchants who have been helped
met('kit', 'hail.fuel', {
  helped: [`"Cap, it's Kit Sorrel, and yes, I've done it again. I still owe you for the last jump."`, `"It's me. Dry again. I've your name at the top of my debts, and I'm adding a line."`],
  old: [`"Net Thirty. You know me. You know what I'm about to ask."`],
});
met('kit', 'combat.mayday', { helped: [`"Mayday! Kit Sorrel! You pulled me out once, and I hate to ask twice!"`] });
met('thatcher', 'hail.fuel', {
  helped: [`"It's Gus Thatcher. You helped me before, and I'm ashamed to say it's the same trouble."`, `"Pal, it's the Borrowed Mule again. I never did pay you for the last lot."`],
  old: [`"You'll know my voice by now. Half a jump short, as usual."`],
});
met('loam', 'hail.fuel', { helped: [`"Master, it's Eben Loam. I've run dry again, and I've a sack of beans with your name on it."`], old: [`"Rain At Last. I expect you guessed."`] });
met('yarrow', 'combat.mayday', { helped: [`"Mayday! Late Frost again! You came last time, so I'm calling you by name!"`] });
met('crane', 'combat.mayday', { helped: [`"Crane, Fair Market. Cousin, I'm already in your debt, and I'm asking to go deeper."`] });
met('penhale', 'combat.mayday', { helped: [`"MAYDAY. Liner Meridian Dawn. Pilot, you answered once before, and the company remembers it."`] });
met('any.merchant', 'hail.fuel', {
  helped: [`"You gave us fuel once before. I'm sorry to ask again."`, `"It's us again, out of fuel. We paid you back last time and we will this time."`],
  second: [`"We've met on this lane. I'm dry, I'm afraid."`],
});
met('any.merchant', 'combat.mayday', { helped: [`"Mayday! You saved this ship once. Raiders on us again!"`] });
// escort captains hired before
met('marsh', 'bar.hire', { second: [`"You again, Number. {amount|Same rate} a day, and I get the warm berth."`], old: [`"I know your ship's habits by now. {amount|The usual} a day."`] });
met('verrin', 'bar.hire', { second: [`"You paid on time before. {amount|The same} a day, on the same terms."`], old: [`"You know how I fly. {amount|The usual} a day, mornings."`] });
met('kaz', 'bar.hire', { second: [`"Cap! Take me on again. {amount|Same rate}, and I've got faster since."`], old: [`"You and me again? {amount|The usual} a day. They know my name on two pads now."`] });
met('none.mercenary', 'bar.hire', { second: [`"I've flown for you before. {amount|The rate} a day, and you know what you get."`], old: [`"You're a good payer. {amount|The usual} a day."`] });
// ------------------------------------------------------------------------------- the six peoples
// ------------------------------------------------------------------------------- the six peoples
// Lines only one people would say, added to the crowd pools (chosen when the speaker's face, or ctx.species,
// is theirs), and a mixed galaxy in the bars, the rumours and the log. Each people talks about what its
// animal wants (docs/STORY.md, "Peoples"): a Tolm about your hull, a Rhask about whether you ran.
also('fed.customs', 'hail.inspect', 'insect', [
  `"A search, under Regulation Nine. Customs. I am the one assigned to you, and I'll follow this until it ends."`,
  `"Purpose: inspection. Meridian Customs. The trail of this cargo runs back to a haven, and I've followed it here."`,
  `"You are the eleventh vessel on today's roster. Hold position. It's nothing against you, it's the order of things."`,
]);
also('fed.patrol', 'hail.inspect', 'insect', [
  `"A cargo scan. Federation patrol. Hold your heading. The wing will keep formation round you while I look."`,
  `"Contraband, bay two. Federation patrol. I can't leave my place in the line, so Customs will come to you."`,
]);
also('fed.patrol', 'hail.fine', 'insect', [
  `"A collection. Federation patrol. {amount} is owed to the office, and the office is all of us."`,
  `"{amount}, three notices, none answered. It isn't mine to forgive. It belongs to the roster."`,
]);
also('reb.militia', 'hail.inspect', 'lizard', [
  `"Militia. Cut your drive. It's a cold morning and I'm slow and cross in the cold, so open the hold."`,
  `"Militia stop. This is my family's ground you're flying over, and I'll see what you're carrying across it."`,
]);
also('reb.militia', 'hail.inspect', 'raptor', [
  `"Militia. Three boats, one pack. Cut your drive. If you run we chase, and we can't help that."`,
  `"Heave to, and don't run. It's a great deal harder for us to stop once you have."`,
]);
also('reb.militia', 'hail.fine', 'lizard', [`"You owe the farms {amount}. We can wait. We're good at waiting, and we've waited since harvest."`]);
also('reb.militia', 'hail.fine', 'raptor', [`"{amount} owing. A debt to one farm is a debt to the pack, and the whole pack has come to collect."`]);
also('aur.officer', 'hail.inspect', 'avian', [
  `"Outsider. Your hull has been repainted since you were last through, and badly. Halt, and open the hold."`,
  `"You will halt. I outrank everyone in this lane, and I remember what was said about your cargo."`,
]);
also('aur.officer', 'hail.fine', 'avian', [`"{amount} is owed. The Court does not forget a face, and it has kept yours three seasons."`]);
also('none.mercenary', 'hail.inspect', 'lizard', [`"Harbour militia. I've held this stretch of lane all day and I'm in no hurry. Cut your drive."`]);
also('none.mercenary', 'hail.inspect', 'jelly', [`"Harbour militia. There's a fee on that cargo, and there's no rush about it, the tide won't turn for hours. Hold position."`]);
also('none.mercenary', 'bar.hire', 'lizard', [`"{amount} a day. Keep the ship warm and I'll hold whatever station you give me, for as long as you like."`]);
also('none.mercenary', 'bar.hire', 'raptor', [`"{amount} a day buys me. I'll chase anything that runs from you, and I'll not need telling."`]);
also('none.mercenary', 'bar.hire', 'crust', [`"{amount} a day. That's a sound hull you've got, and I'd be glad to fly beside it."`]);
also('pir.low', 'hail.tribute', 'raptor', [
  `"Three skiffs, one pack. It's {amount}. Don't run, because if you run we have to chase you."`,
  `"You held your course when you saw us. We respect that. It's still {amount}."`,
]);
also('pir.low', 'hail.tribute', 'crust', [`"Good plating, that. Pay {amount} and you keep all of it."`, `"{amount}. I'd as soon have your hull as your money, so don't make me choose."`]);
also('pir.low', 'hail.tribute', 'lizard', [`"It's {amount}. We've sat cold on this lane all night, and we can sit here all day as well."`]);
also('pir.low', 'hail.tribute', 'insect', [`"A toll, {amount}. It isn't for me. It goes back to the nest, every credit."`]);
also('pir.low', 'hail.tribute', 'avian', [`"New paint on your stern, and a different registry under it. I remember the old one. {amount}."`]);
also('pir.low', 'hail.tribute', 'jelly', [`"It's {amount}. There's no hurry. We'll drift alongside until you've decided."`]);
also('pir.captain', 'hail.tribute', 'raptor', [`"My pack has tested your escorts for two days, and we know where the gap is. {amount}."`]);
also('pir.captain', 'hail.tribute', 'crust', [`"I've outgrown this ship, and yours is the next size up. Pay {amount} and I'll look elsewhere for one."`]);
also('pir.captain', 'hail.tribute', 'insect', [`"A toll: {amount}. I waited here four days without moving for a ship like yours."`]);
also('pir.captain', 'hail.tribute', 'avian', [`"You fired on a crow-flight skiff two seasons back. We remember faces. {amount}."`]);
also('pir.captain', 'hail.tribute', 'lizard', [`"This lane is my rock, and I've held it eleven seasons. {amount}."`]);
also('pir.warlord', 'hail.tribute', 'crust', [`"This is my fifth hull, and every ship behind me is waiting to move up into it. {amount}."`]);
also('pir.warlord', 'hail.tribute', 'raptor', [`"The pack is forty ships, and I ate first at every kill. {amount}."`]);
also('reb.trader', 'hail.fuel', 'lizard', [
  `"Out of fuel, and the heater went with it. I'm slowing down in this cold. A jump's worth, please."`,
  `"Raiders caught me two jumps back and I dumped the cargo to get clear. I've no freight now, and no fuel."`,
]);
also('none.trader', 'hail.fuel', 'jelly', [`"The tanks are dry. There's no hurry, I've drifted nine days and it's been restful. A jump's worth, when you can."`]);
also('none.trader', 'hail.fuel', 'crust', [`"Dry tanks. That's a fine hull you have. One jump's worth, and I pay what you ask."`]);
also('none.trader', 'hail.fuel', 'lizard', [`"Dry tanks and a cold cabin. I'll pay over the rate for one jump and a warm pad."`]);
also('any.merchant', 'hail.fuel', 'avian', [`"Out of fuel. I'm late for the season's run south, and the whole flight has gone on without me."`]);
also('any.merchant', 'combat.mayday', 'raptor', [`"Mayday! One ship, no pack! I'm running, and that only makes them keener!"`]);
// The bar, with everyone in it.
add('bar.scene', 'fed', [
  `Kessin clerks from the customs house have the end table, twelve of them, and none ordered until the senior did.`,
  `A Kessin patrol wing is drinking in formation order. The lamp over their table is turned low for the moth-kind among them.`,
]);
add('bar.scene', 'reb', [
  `Mesket farmers have the benches by the stove, basking, and the room lets them be.`,
  `A Rhask militia pack is eating from one dish, the leader first.`,
]);
add('bar.scene', 'aur', [
  `Sirren courtiers sit along the far wall in order of rank, from the highest perch to the lowest.`,
  `An owl-flight Lector is awake on the top perch, which is rare by day. A crow-flight clerk is turning over a button somebody dropped.`,
]);
add('bar.scene', 'pir', [
  `Every Tolm in the room has a booth with a wall at their back. One booth is curtained, and the room keeps clear of it.`,
  `Rhask boarders are dicing at the long table. The one with the most kills throws first.`,
]);
add('bar.scene', 'none', [
  `The back room is a hand deep in warm water for the Oolan brokers, who have been discussing one contract since yesterday.`,
  `An Oolan underwriter and a Mesket hauler are doing business by the window, neither in any hurry.`,
]);
add('bar.patron', '_', [
  `A human hauler is offering to sell another captain's route to anyone at the bar, and asking what it's worth.`,
  `A Tolm salvager is describing a wreck she stripped, bay by bay, to a table that has stopped eating.`,
  `A Sirren matriarch is buying nothing. She is looking at the ships on the pad through the window and counting.`,
  `A Rhask pack lead walks in, and six more follow before the door has closed.`,
]);
add('bar.patron', 'fed', [`A Kessin customs clerk asks which office you answer to. When you say none, she is sorry for you and says so.`]);
add('bar.patron', 'reb', [`An old Mesket farmer has the warm seat by the stove. She was offered money for her land once, and she is still telling people what she said.`]);
add('bar.patron', 'aur', [`Two Sirren officers are disputing a perch. The lower-ranked one gives way without a word being said.`]);
add('bar.patron', 'pir', [`A Tolm gunner is showing the stump of a claw he lost last month. It's growing back, he says, and orders another drink.`]);
add('bar.patron', 'none', [`An Oolan underwriter has her helmet off in the flooded back room. The regulars look away, which is the courtesy.`]);
// What the bars say about each people, and about humans.
add('rumour.talk', '_', [
  `A hauler: "A Rhask pack, six or seven ships. If you see one of them, the others are already behind you."`,
  `A militia pilot: "Raptors run down whatever runs. I've seen a pack chase a courier across three systems for nothing."`,
  `A yard hand: "Tolm crews come to every wreck. If there's no wreck handy, some of them will make one out of you."`,
  `A liner steward: "The Sirren flocks tow a big ship home to the nest for their young. If you're taken in tow, call for help. A tow can be cut."`,
  `An old pilot: "Somebody raided a Sirren nest last season and came out with three ships. The whole flock dropped everything to cover the chicks."`,
  `A mechanic: "Fly too close to an Oolan and she'll shock you. Engines, guns or shields, out for a minute. She doesn't mean it, and she doesn't stay."`,
  `A Mesket hauler: "A human captain has a price. Find it and he goes home. Then he comes back next week for more."`,
  `A Kessin clerk: "A human's price holds until someone offers a better one. We do not hire them as escorts."`,
  `A Tolm shipwright: "Humans. They'll sell you their own captain's course for the cost of a refit."`,
  `A Sirren courier: "In a shortage a human port charges three times the price, and calls it the market."`,
]);
add('rumour.price', '_', [
  `An Oolan broker, her light steady: "{cargo|Goods} are {amount} at {planet|a port nearby}. There's no rush, that price will hold a season."`,
  `A Kessin clerk: "{cargo|Goods}, {amount}, {planet|a port nearby}. I followed that figure back to its source, and it is sound."`,
  `A Mesket hauler: "{planet|A port nearby} pays {amount} for {cargo|goods}. I'd go myself, but it's cold out that way."`,
]);
// Brant's margin notes and the log see the same galaxy.
add('system.card', 'fed', [`Kessin patrol wings. They hold formation.`]);
add('system.card', 'reb', [`Mesket farm worlds. Land after midday.`]);
add('system.card', 'aur', [`Sirren aerie cities. Outsiders use the low pads.`]);
add('system.card', 'pir', [`Rhask packs here. Don't run.`]);
add('system.card', 'none', [`Oolan guild-hall. Nothing is hurried.`]);
add('log.arrive', 'fed', [
  `{system|Federation space}. The customs house here is Kessin-run, and the queue moves in strict order.`,
  `Arrived, {system|Federation space}. A Kessin patrol wing passed in a line of twelve, and not one of them looked aside.`,
]);
add('log.arrive', 'reb', [
  `{system|Colonial space}. Mesket farm country: the pads are quiet until the day warms up.`,
  `Arrived, {system|Colonial space}. A Rhask militia pack looked us over, and lost interest when we held our course.`,
]);
add('log.arrive', 'aur', [
  `{system|Aurelian space}. The cities here are Sirren aeries, built high, with the outsiders' pads at the bottom.`,
  `Arrived, {system|Aurelian space}. The whole Sirren patrol turned to look at us together, then turned away.`,
]);
add('log.arrive', 'none', [
  `{system|A free system}. The Guild hall here is Oolan-run. Business is slow and the prices are fair.`,
  `Arrived, {system|independent space}. Mesket haulers are parked sunward of the pad with their engines off, warming up.`,
]);
add('log.arrive', 'pir', [
  `{system|Rim space}. A Rhask pack is working this lane. The advice is to hold course and not run.`,
  `Arrived, {system|a Rim system}. A Tolm corsair near the haven is carrying plating from at least four other ships.`,
]);
add('log.dock', 'fed', [`Docked at {planet|a Federation port}. A Kessin clerk stated the fee, then the regulation, then her name.`]);
add('log.dock', 'reb', [`Docked at {planet|a Colonial port}. The Mesket pad crew were warming themselves on our drive housing.`]);
add('log.dock', 'aur', [`Docked at {planet|an Aurelian port}. The Sirren steward remarked on our new paint before we'd opened the lock.`]);
add('log.dock', 'none', [`Docked at {planet|a free port}. The Oolan harbour clerk took an hour over our papers and charged us less for not complaining.`]);
add('log.dock', 'pir', [`Docked at {planet|a haven}. A Tolm yard hand walked round our hull twice and offered to buy the stern plating.`]);
// The same wants, when they are being mean about it.
mean('hail.strip', [
  `"I'm taking the plating, the bays and the drive housings. If you're aboard when we cut, that's your affair."`,
  `"I need a wreck. You're about to be one."`,
  `"Don't strike. I don't want a prize, I want parts."`,
]);
mean('hail.nest', [
  `"My chicks will have the ship. What becomes of the crew is up to the crew."`,
  `"You're the biggest thing in this lane. The flock always takes the biggest."`,
]);
mean('hail.pack', [
  `"Run. Please. They've been penned up for a week."`,
  `"Six of us. We'll take you apart from six sides, and the leader eats first."`,
]);
mean('hail.buyoff', [
  `"{amount|Everything you have}. That's the price, and it went up while you were reading it."`,
  `"I've been paid to kill you. Outbid them, and be quick, my gunners are on a share."`,
]);
who('hail.pack', { crowd: 'pir.low', species: 'raptor', anyGov: true });
who('hail.strip', { crowd: 'pir.captain', species: 'crust', anyGov: true });
who('hail.nest', { crowd: 'pir.warlord', species: 'avian', anyGov: true });
who('hail.shock', { crowd: 'none.trader', species: 'jelly', anyGov: true });
who('hail.swarm', { crowd: 'pir.captain', species: 'insect', anyGov: true });
who('hail.buyoff', { crowd: 'pir.captain', species: 'human', anyGov: true });
who('hail.betray', { crowd: 'none.mercenary', species: 'human', anyGov: true });
who('hail.bribe', { crowd: { by: 'gov', fed: 'fed.customs', reb: 'reb.militia', aur: 'aur.officer', none: 'none.mercenary', _: 'fed.customs' }, species: 'human' });
// ===================================================================================== the peoples' own lines
// What an unnamed person of each people says (docs/STORY.md, "Peoples"; docs/CAST.md, Part 5). spl(kind, people, lines):
// drawn for a speaker of that people (ctx.species, or the face they were dealt), never for anyone else. The plain
// pools above stay for anyone. Each people asks for what it wants: a Tolm your plating, a Sirren a hull for the nest,
// a Rhask calls the pack, an Oolan says sorry for the shock, a Kessin cites the schedule, a Mesket bargains slowly,
// and a human names a price.
const addNew = (kind, key, lines) => add(kind, key, lines.filter(t => !allOf(K[kind]).includes(t)));

// ---- the shared barks, deeper: anyone may say these (a ship the sim gives no people, or a speaker whose own lines are said)
addNew('call.backuphere', null, [`Second patrol on station. Where's the fight?`, `In from the jump point. Who's the target?`, `Here. Took the long way, sorry.`, `Support's arrived. Pick a ship for us.`, `On station. We'll take the ones on your stern.`,
  `We're in. Fall back if you need to and we'll cover.`, `Relief wing in the system. Weapons free on hostiles.`, `Arrived. Keep them busy and we'll come in on the flank.`, `Two more hulls for you. Point us at them.`, `On scene now. Stay on your heading.`, `We heard you all the way from the pad. Engaging.`, `Support here. Which of them hit you first?`]);
addNew('call.breakoff', null, [`Screens down. Opening the range.`, `Out of this pass until the shields come back.`, `Pulling wide to recharge.`, `Shields are spent. Standing off a minute.`, `I'll be back when the screens are.`, `Extending. Keep them off me while I charge.`]);
addNew('call.reengage', null, [`Screens back to full. Coming in.`, `Charged. Turning back toward them.`, `Shields are holding again. In we go.`, `That's the screens up. Back to it.`, `Recharged and turning. Same target.`, `Shields up, guns warm. Going in.`]);
addNew('call.retire', null, [`Holed. Taking her out of the line.`, `I've lost a gun. Pulling back to mend.`, `Falling out of the fight for a minute.`, `Hull's going. Getting clear.`]);
addNew('call.regroup', null, [`Patched. Back in on the next pass.`, `Repairs done, more or less. Coming round.`, `I'm back. Who needs a hand?`, `Screens up and the leak's stopped. In again.`]);
addNew('call.break', '_', [`Drive's damaged. I'm going while it still runs.`, `That's it for me. Clear of the fight.`, `Pulling out. You can have the rest.`, `I've had enough of this one. Leaving.`, `We're done. Turning for the jump point.`, `Too much damage. Breaking off.`, `Running for it. Don't follow.`, `I'm out of this. Keep your guns off my stern.`]);
addNew('call.respond', null, [`We have your call. Coming in now.`, `Heard. Hold your course and we'll find you.`, `On our way to you. Keep transmitting.`, `Distress received. We're turning toward you.`, `Patrol inbound. Don't jump, we're nearly there.`, `We've got your position. A minute out.`]);

addNew('call.shock', null, [`The charge went before we could hold it. We're sorry.`, `Your guns will wake again in a while.`, `We're drifting on now. Please don't follow.`, `That was the coils, not us. Keep away from them.`,
  `There. Your shields are down, and we're leaving.`, `We felt you close and it went out of us.`, `Discharged. The light in here is very bright and very sorry.`, `It's spent now. We'll go on with the current.`, `You'll have your engines back before the tide turns.`, `We startled. We'll not be here when your drive comes back.`]);

// ---- deeper for the peoples who fly in numbers (Rhask packs and Tolm crews are most of a hunter's fights)
spl('call.break', 'raptor', [`Pack, off. It's not worth a pack-mate.`, `We've lost one. Everyone back to the nest.`, `Leader says break, so we break.`, `Too many guns on this one. We'll come back for it.`,
  `Off her, all of you. We'll try the other flank another day.`, `It isn't running and it's hitting back. Leave it.`, `Pull out together. No one stays behind.`, `Hurt, and the pack's thinning. Going.`]);
spl('call.taunt', 'raptor', [`Pack's closing. You'll hear us before you see us.`, `Hold that course. It won't save you, but we'll think better of you.`, `Starboard flank. We marked it last time.`, `All of us at once. Go.`,
  `Leader eats first. That's your hold.`, `Nest-kin, take her drive. I'll keep her guns busy.`]);
spl('call.break', 'crust', [`Measured wrong. She's bigger than she looked. Off.`, `Lost a claw-mount and a gun. Backing away.`, `Not worth the shell. Going.`, `Sideways out of this, all of you.`,
  `There'll be other wrecks. Leave this one.`, `Plate's cracked. Going home to mend.`]);
spl('call.taunt', 'crust', [`Your plating's better than mine, and I'm having it.`, `We've measured you. You're smaller.`, `Coming round your side, where your guns don't reach.`, `Keep the frame whole, lads. The rest can go.`,
  `I'll knock twice on your hull. The second time's with a boarding claw.`, `Sound bays on that one. Don't shoot the bays.`]);
addNew('combat.assist', 'none', [`"Free-port patrol. We'll take the raiders off you, and the port's fee is waived today."`, `"Harbour wing here. Stay on your heading and let us at them."`, `"Patrol coming in. Keep your shields up and your cargo aboard."`]);

addNew('call.shock', null, [`The coils were full and you came too near. It's gone out of us now.`, `Your guns are quiet for a while. Ours never wanted to fire.`, `We're sorry about your drive. It'll come back.`,
  `You crowded us, and the hull let go its charge.`, `Discharged on the nearest ship, and that was yours.`, `Our light's dimming again. Go on, and so shall we.`, `That was the whole charge. We've nothing left to sting with.`,
  `The current's turning us away from you now.`, `Your shields are dark and we're drifting off. Nothing more will happen.`, `It wasn't meant for you. It was meant for whoever came close.`]);

// ---- Humans
spl('call.taunt', 'human', [
  `Your hold's worth more than my fuel bill, so I'm coming in.`,
  `I'm paid by the ton recovered. Hold still.`,
  `Guns on the {target|freighter}. Don't hole the cargo, it's half my share.`,
  `I've a loan due Thursday and you're carrying it.`,
  `Closing. Whatever's in that hold, it's mine at cost.`,
  `This run's been dry for a week and you're the first full hold I've seen.`,
  `Easy on the hold. Scorched goods fetch half.`,
  `I'm on a percentage. Make it a good one.`,
  `Contract says stop you. Doesn't say how gently.`,
  `Coming alongside. Every minute I'm out here costs me fuel.`,
  `Someone's paying for this lane tonight, and it looks like you.`,
  `Take the guns off her first. A whole hull sells for double.`,
  `Going in. The owners want results by the end of the shift.`,
  `Hold your course. I've crew to pay at the next port.`,
  `Fire on the drive only. The rest we can sell.`,
]);
spl('call.break', 'human', [
  `This isn't paying. I'm out.`,
  `Not for what they're paying me. Breaking off.`,
  `Repairs'll cost more than the take. Leaving.`,
  `No pay, no fight. Turning for home.`,
  `The money's gone with the leader, and so am I.`,
  `Breaking off. I'm not dying for a quarter share.`,
  `Too many of them for the price. Run.`,
  `Write it off. We'll come back when it's cheaper.`,
  `My insurance doesn't cover this. I'm gone.`,
  `Losing money every second. Out, out.`,
  `That's my hull they're spending. Pulling away.`,
]);
spl('call.flank', 'human', [
  `Spread out. Whoever stops the {target|freighter} gets the first share.`,
  `Box her in. Keep your fire off the hold.`,
  `Two wide, two low. Bonus to the ship that takes her drive.`,
  `Get round her stern. The cargo's in the aft bays.`,
  `Pincer her. I'm not chasing that hull across the system.`,
  `Wide on both sides. Make her choose who to shoot.`,
  `Close the gap on the {target|big one}. Fast, before her friends come.`,
  `Flank her and hold. We talk price once she's stopped.`,
]);
spl('call.cover', 'human', [
  `Hold on, {friend|friend}. You owe me for this one.`,
  `Got him off you. That's a drink you're buying.`,
  `Coming across your stern. Don't charge me for the paint.`,
  `I see him. Keep flying, I want my share of you back in one piece.`,
  `Covering. Put it on my tab with the others.`,
]);
spl('call.surrender', 'human', [
  `We strike. Take the cargo, it's insured.`,
  `Enough. Name your price and stop shooting.`,
  `Colours down. The hold's yours, the ship's still on loan.`,
  `Quarter. I've a ransom bond, my owners will pay.`,
  `Hold fire. There's nothing aboard worth dying for.`,
  `You win. Let's settle this like business.`,
]);
spl('call.noquarter', 'human', [
  `Then I'll make you pay for every plate.`,
  `No quarter? Fine. You'll earn this hold.`,
  `Then it costs you more than it's worth.`,
  `You'll spend more on repairs than you'll take off us.`,
  `Fine. Bill me for the shells.`,
]);
spl('call.ambush', 'human', [
  `Now. They flew right into the toll.`,
  `Go. That's a full hold and no escort.`,
  `Out of the dust. Mind the cargo bays.`,
  `Six hours waiting. Collect.`,
  `Now, while they're still reading their charts.`,
]);
spl('call.ram', 'human', [
  `If I can't sell her, neither can you.`,
  `Guns are gone. Still got the hull, and it's paid off.`,
  `Brace. This one's on the insurers.`,
  `I'm not losing her for nothing. Ramming.`,
]);
spl('call.leaderdown', 'human', [
  `The {lead|boss} is gone. Her share's split, form on me.`,
  `We've lost the {lead|leader}. I'm in charge, and I set the shares now.`,
  `Boss is down. Anyone who stays gets a full share.`,
  `{lead|Lead}'s out. Same job, better split. On me.`,
]);
spl('call.dumped', 'human', [
  `Take it. I'll bill the owners.`,
  `Cargo's out. It's cheaper than a new hull.`,
  `There, it's all in the pods. Insurers can argue about it.`,
  `Jettisoned. Write that down, I'll need it for the claim.`,
]);
spl('call.respond', 'human', [
  `Mayday received. Hold on, we'll be there in two minutes.`,
  `Patrol responding. Keep your shields up and your manifest handy.`,
  `We hear you. Salvage claims are void while we're on scene.`,
  `On our way. Don't pay them anything.`,
  `Coming to you. The bounty on those raiders is ours, mind.`,
  `Distress logged. Two cutters inbound.`,
]);
spl('call.backuphere', 'human', [
  `On station. Who's paying for this?`,
  `Support in. Point us at something with a bounty on it.`,
  `We came. Overtime's on your report, not mine.`,
  `Reinforcements here. Let's be quick, fuel's dear this month.`,
  `Sorry we're late. Engaging.`,
]);
spl('call.backup', 'human', [
  `Taking fire. Any unit, there's a bounty on these.`,
  `Outgunned out here. Send whatever's fuelled.`,
  `Requesting support. I'm not losing this cutter on my record.`,
  `Need another hull. We'll split the bounty.`,
]);
spl('call.thanks', 'human', [
  `Thank you. My owners will hear about this.`,
  `You saved the cargo. I'll see you're paid for it.`,
  `I owe you. I pay my debts, eventually.`,
  `Thanks. That's a hold of goods I'd have had to explain to the owners.`,
  `Drinks on me at the next port, within reason.`,
  `You came. The insurers would have taken weeks.`,
]);
spl('call.stray', 'human', [
  `Watch your fire. That's my paint.`,
  `You hit us. I'm sending you the bill.`,
  `That shot cost me a plate. Who's paying?`,
]);
spl('call.loot', 'human', [
  `Got the cargo. Running before the price drops.`,
  `Hold's full. Somebody tally it.`,
  `That'll pay the crew. Away.`,
]);
spl('call.retire', 'human', [
  `I'm hit. Pulling back before it costs me the ship.`,
  `Too hot for the money. Going wide.`,
  `Falling back to mend. Shields aren't cheap.`,
]);
spl('call.regroup', 'human', [
  `Shields are back. Let's earn our share.`,
  `Mended enough. Going back for the hold.`,
  `Back in. That cargo's still out there.`,
]);
spl('call.scavenge', 'human', [
  `No one's claiming this one? Then she's mine to sell.`,
  `Salvage. I'll file it before anyone asks.`,
  `Still some plate on her. Cut it loose.`,
]);
spl('combat.mayday', 'human', [
  `"Mayday. Freighter under attack in {system|this system}. I'll pay whoever drives them off."`,
  `"Any armed ship: I'm carrying insured goods and the insurers pay a finder's fee."`,
  `"Raiders on us. I've a contract due in two days and I can't make it with a holed hold."`,
  `"This is {name|a freighter}. They want the cargo. I'll split it with anyone who stops them."`,
  `"Mayday, mayday. Name your rate, I'll pay it. Just get them off me."`,
  `"We're being robbed. There's a reward, and I'll say so in writing."`,
  `"Help us. The ship's on loan and so's the cargo, and I'm not insured for either."`,
  `"Any ship. Pirates on both quarters. I'm good for salvage rates and a bonus."`,
  `"Raiders closing on {name|us}. My owners will pay you, they've paid worse."`,
  `"Mayday. I paid for an escort and he's gone. I'll pay you double what I paid him."`,
  `"Under fire in {system|this system}. Whatever they offered you, I'll beat it."`,
  `"This lane's supposed to be patrolled and I pay the tax for it. Somebody come and earn it."`,
]);
spl('combat.lastwords', 'human', [
  `"Tell the insurers it wasn't my fault—"`,
  `"Not the hull, she's not paid off—"`,
  `"Should've paid the toll."`,
  `"Somebody tell my owners I want my share sent home."`,
  `"Damn you, that was the last of the loan."`,
]);
spl('combat.assist', 'human', [
  `"{ship|Freighter}, patrol here. Hold your heading, we're engaging. Keep your receipts for the report."`,
  `"Hostiles identified. We're on them, and the bounty's ours."`,
  `"Patrol to the {ship|freighter}: stay on course. We'll take them off you."`,
  `"Coming in on your port side. Don't fire on us, we bill for damage."`,
  `"Hold on. We've two cutters inbound, and there's a price on these raiders."`,
  `"Patrol responding. You'll be asked to sign a statement after."`,
]);
spl('hail.tribute', 'human', [
  `"The toll on this lane is {amount}. It's business. Pay it and you fly on."`,
  `"{amount}, and I don't touch your hold. That's the going rate this month."`,
  `"I'll take {amount}. It's less than a refit, and you'll need one if you don't."`,
  `"Cut your drive. {amount} and we're done. I've two more ships to stop today."`,
  `"Here's my price: {amount}. It's fair, and it won't be cheaper on the way back."`,
  `"I've crew to pay. {amount} covers it, and you go home with your cargo."`,
  `"Price went up since the last patrol came through. It's {amount} now."`,
  `"Toll's due. Pay it and nothing happens. Don't and it costs you more."`,
  `"I'm not here to fight. I'm here to be paid. Name what you can spare and I'll tell you if it's enough."`,
  `"Your owners can afford it. Pay the toll and log it as a fee."`,
  `"{amount} to pass. I'll even give you a receipt for your books."`,
]);
spl('hail.surrender', 'human', [
  `"We strike. The hold's yours, take what's worth anything and let us go. The ship's still on loan."`,
  `"Enough. This job's cost me more than it paid. Take the cargo and I'll go home."`,
  `"Hold your fire. There's {amount} in the hold, it's yours. I'd sooner lose that than the ship."`,
  `"You've won. Let's not waste each other's time: the cargo for our lives, and we're gone."`,
  `"Colours down. I've a family that can raise a ransom, but I'd rather you took the freight."`,
  `"Quarter. Take the hold, I'm not paid enough to die for it."`,
]);
spl('hail.fuel', 'human', [
  `"Tanks are dry in {system|this system}. I'll pay a fair price for a jump's worth, or near it."`,
  `"Any ship: I'm stranded with a hold I can't sell from here. A jump's fuel and I'll pay at the pad."`,
  `"I misjudged the burn. Can you spare a jump? I'll owe you, and I'm good for it."`,
  `"Out of fuel and the next pad's charging double. Sell me a jump's worth."`,
  `"One jump of fuel and you get a share of the cargo, a good share, worth more than the fuel."`,
  `"Dry tanks. I've a contract running out by the hour. Name a price for a jump."`,
  `"I'm not begging. I'll pay. One jump of fuel and you can name the figure."`,
]);
spl('hail.rumour', 'human', [
  `"I've news, free, and a lead that's worth {amount} to the right ship, if you're buying."`,
  `"Courier. Gossip costs nothing. Where the money is costs {amount}."`,
  `"I know where a hold's going cheap. {amount} and I'll tell you."`,
  `"There's a wreck two jumps off no one's filed. That's worth {amount}, to you."`,
  `"News is free. The useful part's {amount}, and it won't hold long."`,
  `"I'll sell you a price before it changes. {amount}, take it or don't."`,
]);
spl('hail.inspect', 'human', [
  `"{ship|Vessel}, cut your drive and stand by for inspection. It's quicker if you cooperate."`,
  `"Customs. You're selected for search. Don't make me fill in the long form."`,
  `"Hold your heading. Your scan doesn't match your manifest, so I'm coming to look."`,
  `"Inspection. If everything's in order you're on your way in ten minutes."`,
  `"Stand to. I'm boarding. There's a fee if I find anything, and a bigger one if you hide it."`,
  `"Customs stop. Open the hold. I'd sooner do this quickly than properly."`,
]);
spl('hail.fine', 'human', [
  `"You've {amount} outstanding on your registry. Pay it now and I'll waive the late charge."`,
  `"{amount} owed. Pay up and we both get on with our day."`,
  `"There's a fine of {amount} against you. I'm paid to collect it, so I'm collecting."`,
  `"Fine's {amount}. Settle it here or it doubles at the next port."`,
]);
spl('hail.thanks.standing', 'human', [
  `"That's going on your record, in your favour, and it saves me writing a report."`,
  `"Call it even. I'm striking the fine off your registry for that."`,
  `"Commendation logged. It'll help next time someone wants to fine you."`,
]);
spl('hail.thanks.gift', 'human', [
  `"I'm sending {amount} across. It's a fraction of the cargo you saved, but it's honest."`,
  `"My owners authorised a reward, and {amount} is on its way to you."`,
  `"Take a share of the hold. You earned it more than I did."`,
]);
spl('hail.thanks.friend', 'human', [
  `"I'll remember that. Next time you need a price, ask me first."`,
  `"I owe you. I don't say that to many people, because it costs me."`,
  `"Anything you want hauled, I'll do it once at cost, and I don't say that twice."`,
]);
spl('bar.patron', 'human', [
  `A human hauler at the counter: "Fuel went up four credits a ton because one freighter's late. They call that the market."`,
  `A human deckhand: "I took the job for a quarter share. Then the captain took a better offer and left me on the pad."`,
  `A pilot is arguing a bar tab down by eleven credits and winning.`,
  `A human trader: "My price holds till another one beats it, and one always does."`,
  `A mercenary counts a stack of chits twice and asks the bartender for change.`,
  `A human gunner: "I quit the Rim boats when they stopped paying, not over the killing."`,
]);
spl('rumour.talk', 'human', [
  `A human broker: "If there's a shortage, a human's selling into it at triple. Wait a week and buy from the next one."`,
  `A human hauler: "Raiders off the jump point'll take a toll and go. Pay it, it's cheaper than repairs."`,
  `A human trader: "Hire a human escort and pay him on time. Late pay, and he's flying for the other side."`,
  `A human docker: "Everyone on this pad's got a price, and mine's a hot meal and a dry bunk."`,
  `A human purser: "Insurers pay for cargo, not for heroics. Remember that next time you're tempted."`,
]);
addNew('call.buyoff', null, [
  `Name a figure and I'm gone.`,
  `This isn't paying. Make me an offer.`,
  `Double what they gave me and I never saw you.`,
  `I'll turn round for the right price, but quickly.`,
  `Every ship's got a figure. What's yours?`,
  `Pay me and I'll tell them you got away.`,
  `I'm losing money. You're losing hull. Let's settle.`,
  `Make it worth my fuel and I'll leave.`,
]);
addNew('hail.buyoff', null, [
  `"I'm paid to stop you. Pay me {amount} and I'm paid to let you by."`,
  `"{amount} and I turn round. It's cheaper than a fight for both of us."`,
  `"This contract's not worth the hull. {amount}, and I'm going home."`,
  `"Here's my figure: {amount}. Send it and this never happened."`,
  `"You've a hull worth ten times {amount}. Pay that and keep it."`,
  `"Whatever the owners pay me, it isn't worth dying over. {amount} and I'm gone."`,
]);
addNew('call.betray', null, [
  `Sorry. Better offer.`,
  `They're paying more. Turning on the flagship.`,
  `It was only ever the money. Firing.`,
  `Contract's ended. New one starts now.`,
  `I'm with them now. Nothing personal.`,
  `Pay's late on this side. Changing sides.`,
]);
addNew('call.bribe', null, [
  `We could settle this privately.`,
  `There's a cheaper way than the fine.`,
  `Make it worth my while and I saw nothing.`,
  `I could lose this report, for a fee.`,
  `The form's long. The fee's shorter.`,
  `Fines go to the office. Other payments don't.`,
]);

// ---- The Kessin
spl('call.taunt', 'insect', [
  `Wing, close on the {target|freighter}. Hold her, don't break her.`,
  `Twelve ships, one heading. We're boxing you in now.`,
  `First we stop your drive, then we take the hold.`,
  `You're on our roster now. We don't strike names off.`,
  `Positions three through nine, close the gap above her.`,
  `We've had your trail since the last pad, and it ends in this system.`,
  `Hold your fire until the box is shut, then fire on my mark.`,
  `Six behind you, six ahead. There's no lane out of this.`,
  `We waited eleven days in this drift for a hull like yours.`,
  `All ships, match her turn and stay at four hundred.`,
  `Our share goes to the nest, and yours comes to us.`,
  `Engines first. Then shields. Then we talk.`,
  `The wing turns as one. You'll find you can't outturn twelve.`,
  `Lamps down, everyone. Let her come to us.`,
  `We don't need you dead, only still.`,
]);
spl('call.break', 'insect', [
  `Wing, withdraw. All ships, together, now.`,
  `Formation's broken. We re-form at the jump point.`,
  `Losses are over a third. The order is to leave.`,
  `Lead is gone. Second takes the wing, and the wing is leaving.`,
  `Not paid for this. Wing goes home.`,
  `Too many of them. Turn as one and burn for the edge.`,
  `I'm hit and I'm keeping my place. Wing, leave with me now.`,
  `Pull back. The nest needs ships more than it needs this one.`,
  `Six of twelve left. That's the line we agreed, so we're leaving.`,
  `Breaking off by the book. Keep your spacing on the way out.`,
]);
spl('call.flank', 'insect', [
  `Positions one to four above her, five to eight below.`,
  `Spread to twelve points. Leave her no clear heading.`,
  `Two ships on each quarter of the {target|big one}, closing slowly.`,
  `Fill the gap on her port side now, please.`,
  `Box her. Hold fire until she stops turning.`,
  `Ring formation on the {target|lead ship}, and keep it tight.`,
  `Left half wide, right half narrow. Let her pick the wrong one.`,
  `Hold your stations. She'll run into the far side of the box.`,
]);
spl('call.cover', 'insect', [
  `Number four, you're taking fire. I'm moving into your place.`,
  `Hold on, {friend|wing}. Closing behind you now.`,
  `Seven, drop back. I'll take your position in the line.`,
  `Shields on {friend|your ship} are low. I'm between you and him.`,
  `I see him. Stay in formation and let me take him off you.`,
]);
spl('call.surrender', 'insect', [
  `The wing strikes. All twelve ships cut drives together.`,
  `We ask quarter. Log it, please, and log our names.`,
  `Colours down. Take the hold, leave us the roster.`,
  `We're done. Stop firing and we'll stand to as ordered.`,
  `Surrender by the wing leader, for all ships. We'll wait for your terms here.`,
  `Enough. The cargo is yours. We'd like to go home as a wing.`,
]);
spl('call.noquarter', 'insect', [
  `No quarter, then. The wing holds formation to the last ship.`,
  `Then we finish it together. Close up.`,
  `Refused. Noted. All ships, guns free.`,
  `If we're struck off, we're struck off fighting, so hold the line.`,
  `So be it. Every ship stays in her place.`,
]);
spl('call.ambush', 'insect', [
  `Eleven days in the drift. Now.`,
  `Lamps up. Close the box.`,
  `She's inside the ring. Every ship, move.`,
  `We've been still long enough. Take her.`,
  `On my count, all twelve. Three, two, now.`,
]);
spl('call.ram', 'insect', [
  `No guns left. I still have a hull, and a place in the line.`,
  `For the wing. Ramming.`,
  `I'll stop her drive the hard way, so clear my path.`,
  `Brace, all ships. I'm going into her stern.`,
]);
spl('call.leaderdown', 'insect', [
  `{lead|The leader} is gone, and second takes the wing. Form on me and hold.`,
  `Lead is down and I'm next on the roster, so the orders stand.`,
  `We've lost {lead|the leader}. The wing doesn't stop for it, so close up.`,
  `Lead's out. Every position moves up by one.`,
]);
spl('call.dumped', 'insect', [
  `Cargo out, all of it. Better a light ship than a lost one.`,
  `Jettisoned, twelve crates. Log it and let us go.`,
  `It's in the pods. The hive can buy it again.`,
  `Hold's empty now. Every ship, burn for home.`,
]);
spl('call.respond', 'insect', [
  `Mayday logged, wing of six responding. Hold your heading as it is.`,
  `Your call's received. Two minutes forty out.`,
  `Concord patrol responding. State your crew count, please.`,
  `Distress received and entered. All ships turning now.`,
  `We're coming in as a wing, so stay where you are.`,
  `Your call is on our roster. We'll be with you shortly.`,
]);
spl('call.backuphere', 'insect', [
  `Second wing on station. Where do you need us placed?`,
  `Twelve more ships, reporting. Give us a sector.`,
  `Support arrived as requested. Taking the left of the line.`,
  `On scene. We're joining your formation now.`,
  `Reinforcements in position. Your orders, please.`,
]);
spl('call.backup', 'insect', [
  `Wing under attack. Requesting a second wing at this position.`,
  `We're down to eight. Send the next twelve.`,
  `Support needed here. Bearing and count follow.`,
  `Short four ships. Any Concord wing, please respond.`,
]);
spl('call.thanks', 'insect', [
  `You were useful. We'll enter it in the log.`,
  `Thank you. The wing owes you one debt, recorded.`,
  `Your registry is noted, with thanks.`,
  `We're whole because of you, and the office will hear of it.`,
  `Useful work. The hive doesn't forget a debt.`,
  `Thank you. All of us. We're logging your name now.`,
]);
spl('call.stray', 'insect', [
  `That was your fire on our number three, and we'd like it explained.`,
  `You hit one of ours. It's logged.`,
  `Check your fire. We're on your side of this.`,
]);
spl('call.loot', 'insect', [
  `Hold is full. The wing withdraws together.`,
  `Cargo taken and counted, and the wing is going back to the nest.`,
  `Loaded. Escort the carriers home, the rest of you.`,
]);
spl('call.retire', 'insect', [
  `Shields down. Someone fill my place for two minutes.`,
  `Pulling back to mend. Five takes my position.`,
  `Damaged. Falling to the rear of the line.`,
]);
spl('call.regroup', 'insect', [
  `Shields restored. Returning to my place in the line.`,
  `Mended. The wing re-forms and goes in again.`,
  `All ships back in position. Resume.`,
]);
spl('call.scavenge', 'insect', [
  `An unlisted wreck. We'll carry it off and enter it.`,
  `No owner on the roster. We'll take it, all of it.`,
  `Carriers, strip her. Number everything.`,
]);
spl('combat.mayday', 'insect', [
  `"Mayday. Concord hauler, twelve crew, under attack in {system|this system}. Any armed wing in range, please respond."`,
  `"This is {name|a Kessin carrier}. Two raiders, both on our stern. Shields at forty and falling."`,
  `"Distress, entered at this time. We're one ship alone and we need a wing."`,
  `"Mayday. Our escort was three ships and now it's none. We're carrying for the hive."`,
  `"Any armed ship. We're boxed in by pirates and we can't turn out of it."`,
  `"Carrier in distress. Hold breached, crew count twelve, no losses yet."`,
  `"Mayday. We've been cut off from our wing. Please, any ship, come and be our wing."`,
  `"This is {name|a hive freighter}. They're taking the hold. The cargo is owed to the nest."`,
  `"We're unarmed and alone in {system|this system}, and our position follows for any ship that can come."`,
  `"Mayday. Drive at half. Two ships on us. Nineteen minutes to the jump point, and we won't make it."`,
  `"To the {ship|armed ship} nearby: please help us, and we'll log the debt to your registry."`,
  `"Kessin freighter, under fire. I'm the third officer. The first two are hurt."`,
]);
spl('combat.lastwords', 'insect', [
  `"Strike my name from the roster, and keep the wing going."`,
  `"Log the time. Log the—"`,
  `"Hold the formation without—"`,
  `"Tell the office we kept our place."`,
  `"Twelve of us came. Count the rest home."`,
]);
spl('combat.assist', 'insect', [
  `"{ship|Vessel}, Concord patrol. Hold your heading while we box them in."`,
  `"Twelve ships responding. Stay on course and let them come to us."`,
  `"This is the Kessin wing. First we stop their drives, then we take them in."`,
  `"Patrol to the {ship|freighter}: you're inside our formation now. Don't break out of it."`,
  `"We have your attackers on our roster. They won't leave this system."`,
  `"Concord wing on your port side. Keep steady, we close in ninety seconds."`,
]);
spl('hail.tribute', 'insect', [
  `"The levy for this lane is {amount}. Twelve ships are holding you. Pay, and it's logged as paid."`,
  `"This is the collection wing. You're inside our box. The schedule says {amount}, and the schedule is exact."`,
  `"Cut your drive. The levy is paid to the nest, not to me, so there's no arguing it down."`,
  `"We count twelve ships to your one. Pay {amount} and you'll have a receipt for the next wing."`,
  `"First you stop. Then you pay the levy. Then we enter your registry and you go on."`,
  `"Our rule is one levy a lane a ship. You haven't paid this lane, and it's {amount}."`,
  `"Stand to. We don't haggle and we don't break formation. The levy is the levy."`,
  `"You're listed as unpaid on this lane. Pay {amount} and we'll list you as paid."`,
  `"The wing leader asks the levy. We waited four days here for you, so please don't make it five."`,
  `"Toll collection. Twelve of us, all armed. Pay and we log it, refuse and we take the hold."`,
]);
spl('hail.surrender', 'insect', [
  `"We strike, all twelve. The hold's open. Log it as given, please, and let the wing go home."`,
  `"Enough. We'll dump the cargo, every crate counted. Let us keep the ships."`,
  `"Quarter for the wing. The hold is worth {amount}. Take it and enter our names as struck."`,
  `"We're beaten. First take the hold, then let us go. We won't come back on this lane."`,
  `"Colours down. Six of us are hurt. We ask to leave together."`,
  `"The wing surrenders. Don't break us up. We'll go home as we came."`,
]);
spl('hail.fuel', 'insect', [
  `"Kessin carrier, tanks dry in {system|this system}. One jump's worth would get us to our wing."`,
  `"We're out of fuel and out of formation. A jump's worth, please, and we'll log the debt."`,
  `"Stranded, crew of twelve. We can repay a jump of fuel at the Concord's exact rate."`,
  `"Our scoop failed at the last pad. We have the forms for the claim but not the fuel."`,
  `"We're one ship alone and dry. Please, one jump. The hive pays its debts in full."`,
  `"Fuel request, entered at this time: one jump's worth. We'll pay posted price, to the credit."`,
  `"Our wing went on without us. We'd like to catch them up. Can you spare the fuel?"`,
]);
spl('hail.rumour', 'insect', [
  `"Courier, Concord post. The news is free. A lead I followed to its end costs {amount}."`,
  `"We carry the post and we read the manifests. There's something unclaimed two jumps off, and it's yours for {amount}."`,
  `"I've traced a matter from three pads to one wreck. The location is {amount}, and it's exact."`,
  `"News from the hive, no charge. The lead is on a roster I copied, and that's {amount}."`,
  `"First the news, free. Then a lead, if you want it, at {amount} and not a credit less."`,
  `"There's a cargo the lists don't show. I followed it. {amount} and the trail is yours."`,
]);
spl('hail.inspect', 'insect', [
  `"Concord Customs, office of the lane. Cut your drive. Your manifest is selected for search."`,
  `"Customs inspection, by schedule. First your manifest, then your hold, then your registry."`,
  `"This is the inspection wing. Six ships are holding you, so please don't jettison anything."`,
  `"Your manifest lists eleven crates. Our scan counts twelve. Stand by to be boarded."`,
  `"Customs. We've followed your registry from the last two pads. We'd like to see the hold."`,
  `"Inspection. Stand to and open the hold. It takes nine minutes if nothing's wrong."`,
]);
spl('hail.fine', 'insect', [
  `"Collection office. Your registry shows {amount} unpaid. Payment now, please, in full."`,
  `"The fine is {amount}. It goes to the nest, so there's no settling it privately."`,
  `"You're listed for {amount}, entered at your last pad. Pay it and the entry is closed."`,
  `"We followed this fine across four systems. It's {amount}. We'd like to close the matter."`,
]);
spl('hail.thanks.standing', 'insect', [
  `"Your assistance is entered on the Concord roster, and you're listed as useful."`,
  `"The office has struck your last fine. It was the correct thing to do, and we did it."`,
  `"A commendation is filed against your registry, in the hive's own copy."`,
]);
spl('hail.thanks.gift', 'insect', [
  `"The debt is logged, this wing to your ship, and {amount} is being paid now."`,
  `"You were useful to the hive. {amount} is coming across, exact to the credit."`,
  `"We've paid our debt to you in fuel and credits, and the papers follow."`,
]);
spl('hail.thanks.friend', 'insect', [
  `"Your registry is on our roster now as a friend of the wing. Any Concord ship will know it."`,
  `"We don't forget a debt and we don't drop a name. You'll be met as one of ours."`,
  `"The hive keeps a list of those who were useful. You're on it, near the top."`,
]);
spl('bar.patron', 'insect', [
  `A Kessin clerk: "Twelve forms for one cargo. I've done eleven, and I'll do the last one after this cup."`,
  `Three Kessin pilots share one table and one dish, and turn their heads together when the door opens.`,
  `A Kessin customs officer has turned the lamp over her booth right down and is reading a manifest in the dark.`,
  `A Kessin hauler: "I was a carrier before my change and I'm a navigator now, in the same wing."`,
  `A Kessin dockhand: "My wing left without me this morning. I've checked, and I'm still on their roster."`,
  `A Kessin purser at the counter is counting change in twelves and asking for a receipt.`,
  `A Kessin navigator: "Don't ask her about her first stage. It's not done, and she was a different person."`,
]);
spl('rumour.talk', 'insect', [
  `A Kessin clerk: "A Concord fine follows your registry. We don't drop a matter, so pay it at the first pad."`,
  `A Kessin pilot: "If you see one of our wings, there are eleven more. Don't try to turn out of the box."`,
  `A Kessin customs officer: "No bribes in Concord space. It goes to the nest, so there's no officer to pay."`,
  `A Kessin hauler: "Prices at the hive are exact. Don't haggle, it only wastes both our time."`,
  `A Kessin navigator: "The mantis-kind wait in the drifts for days. If a lane's very quiet, it isn't empty."`,
]);
addNew('log.dock', 'kes', [
  `Docked at {planet|a Kessin hive}. The pad clerk gave us a roster number before the lock opened.`,
  `{planet|Concord station}. Fuel at the posted price, to the credit, and a receipt in triplicate.`,
  `Down at {planet|a Kessin pad}. Customs searched the hold twice and stamped both searches.`,
  `Docked, {planet|Concord port}. The market board has one price for each thing, and no one haggles.`,
  `{planet|A Kessin hive}. Burrowed rock, a long tunnel to the lock, and a queue that moved exactly.`,
  `Landed at {planet|a Concord station}. Every berth is numbered and ours was waiting with our name on it.`,
  `{planet|Kessin pad}. A carrier crew unloaded the ship beside us in eleven minutes flat.`,
  `Docked at {planet|a Kessin hive}. The harbour office wanted our crew list before it wanted the fee.`,
]);
addNew('log.arrive', 'kes', [
  `{system|Concord space}. Traffic control gave us a corridor, a speed and a roster number.`,
  `Arrived in {system|a Kessin system}. A patrol wing of twelve passed us in perfect line.`,
  `{system|Concord space}. Every hold on this lane is scanned, ours included.`,
  `Arrived in {system|a Concord system}. The beacons give exact prices for every port.`,
  `{system|Kessin space}. Crowded lanes, and every ship in them flying to a schedule.`,
  `Arrived in {system|the Concord}. No bribes, no haggling and no closed ports for the lawful.`,
]);
addNew('call.swarm', null, [
  `Close the formation. Leave her no gap.`,
  `All ships, hold her. Don't fire yet.`,
  `Twelve points around her. Keep them.`,
  `She's turning. Match it, all of you.`,
  `No one breaks the box. Hold station.`,
  `Fill the gap at three. Quickly.`,
  `Hold her still. The wing leader will decide.`,
  `Tighten to three hundred. Slowly.`,
  `She can't outturn twelve. Let her try.`,
  `Engines off on her. Keep the box.`,
  `Stay in place. We wait for the order.`,
  `One wing, one turn. Again.`,
]);
addNew('hail.swarm', null, [
  `"You're held by twelve ships. Cut your drive and wait. The wing leader will tell you what follows."`,
  `"We won't destroy you. We'll keep you here until you pay {amount}, or until you're no use to anyone."`,
  `"This is the formation leader. You can't turn out of the box, so please stop trying."`,
  `"First you stop. Then we count your hold. The levy is {amount}, and it's logged when paid."`,
  `"Every ship around you has its place and won't leave it. Stand to and you'll be released in order."`,
  `"We're holding you for the warrant. It's followed you from three pads, and it ends here with us."`,
]);

// ---- The Oolan
spl('call.taunt', 'jelly', [
  `Please don't come any closer, we'll discharge.`,
  `We're drifting your way and we can't turn quickly.`,
  `Stand off, and we'll pass you and be gone.`,
  `It's reached all of me now, and we're coming in.`,
  `You're crowding us, and the coils are filling up.`,
  `Keep your guns down and we'll keep the charge in.`,
  `We don't want your cargo. We want you further off.`,
  `The current brings us to you whether we like it or not.`,
  `We're sorry for what happens if you stay where you are.`,
  `Our light's gone red in here. Back away from the {target|big one}.`,
  `We'll stop your drive and then we'll drift on, that's all.`,
  `I've begun again twice and I'm not afraid of your turrets.`,
  `Come alongside and you'll lose your engines for an hour.`,
  `We're closing slowly. There's time for you to leave.`,
  `It isn't anger. It's the charge, and it's nearly full.`,
]);
spl('call.break', 'jelly', [
  `My helmet's cracked. We're going home to the water.`,
  `This isn't ours to finish. We're letting the current take us.`,
  `We've no charge left and no reason to stay.`,
  `The tide's turned against us. Drifting away now.`,
  `It never reached all of me, this fight, and we're going.`,
  `We're leaking into the suits. Pulling back.`,
  `Too many of you, and we startle too easily, so we're leaving.`,
  `The one who decided for us is gone, and we're drifting apart.`,
  `They didn't pay the season out. We won't stay for nothing.`,
  `We're sorry. We're going, and we won't come back this way.`,
]);
spl('call.flank', 'jelly', [
  `Spread wide and drift in on every side of the {target|big one}.`,
  `Let the current carry you round behind it.`,
  `Two of us high and two below, and all of us slowly.`,
  `Close in from both sides and let the charge do the rest.`,
  `Surround it and wait, it'll come too near one of us.`,
  `Fan out like a bloom and close when it's inside.`,
  `Hold the coils until you're all around the {target|lead ship}.`,
  `Don't rush it. Drift in on its flanks together.`,
]);
spl('call.cover', 'jelly', [
  `I'm drifting between you and him, {friend|friend}.`,
  `Stay behind me and I'll take the shot on my charge.`,
  `Come close to me, they'll not want to follow.`,
  `I see him on you and I'm coming, as quick as I go.`,
  `Let him come near me instead, I'll stop his engines.`,
]);
spl('call.surrender', 'jelly', [
  `Please stop. We're done, and our helmets won't take more.`,
  `We've struck. Take what you like and let us drift.`,
  `Hold your fire, we're venting water.`,
  `It's reached all of us at once, and we yield.`,
  `We'll discharge nothing more. You can see our light.`,
  `Quarter, please. We've young in the tanks aboard.`,
]);
spl('call.noquarter', 'jelly', [
  `Then we'll give all the charge we have left.`,
  `Very well. Come close, and we'll stop your heart's engine.`,
  `We're sorry it's this way, and we won't stop now.`,
  `If you won't let us go, you'll drift with us.`,
  `We're full, and we'll empty it all on you.`,
]);
spl('call.ambush', 'jelly', [
  `We've waited a whole tide for this, so all together, now.`,
  `Discharge as they pass, every ship.`,
  `They drifted right into us. Let it go.`,
  `We were still and they didn't see. Now.`,
  `Wait until they're inside the bloom, and then sting.`,
]);
spl('call.ram', 'jelly', [
  `Our coils are empty, but our hull isn't.`,
  `I've begun again before. Steer us into them.`,
  `There's no charge left. We'll touch them instead.`,
  `We're coming in close, and we won't turn away.`,
]);
spl('call.leaderdown', 'jelly', [
  `The {lead|eldest} is gone. Drift together on me.`,
  `We've lost the {lead|one who led}. I'll decide for us now.`,
  `It hasn't reached all of me, but I'm leading now.`,
  `Stay close. The {lead|leader}'s light has gone out.`,
]);
spl('call.dumped', 'jelly', [
  `It's in the water behind us. Take it and let us go.`,
  `We've let the cargo go, so please let us drift.`,
  `There, the hold's empty. We only want the current.`,
  `Take the pods. We didn't want a quarrel over them.`,
]);
spl('call.respond', 'jelly', [
  `We hear you. We're coming, and we're not quick.`,
  `Tide patrol drifting to you. Hold on a little longer.`,
  `Mayday heard. Keep still, we'll stop their engines for you.`,
  `We're on our way. Don't let them crowd you.`,
  `Coming, and we'll be there before the charge is needed.`,
  `We feel it from here. We're drifting to you now.`,
]);
spl('call.backuphere', 'jelly', [
  `We've drifted in. Point us at them.`,
  `Tide patrol on station. Stand away from them.`,
  `We're here, and the coils are full.`,
  `Sorry it's taken this long, the current was against us.`,
  `We've come. Keep clear while we discharge.`,
]);
spl('call.backup', 'jelly', [
  `They're crowding us and we can't hold them all off.`,
  `Tide patrol needs help here, as soon as it reaches you.`,
  `Our charge is spent and they keep coming, please come.`,
  `We need another hull out here. Drift quickly if you can.`,
]);
spl('call.thanks', 'jelly', [
  `Thank you. You can see my light, and it's gone gold.`,
  `We're grateful, and the whole of me feels it.`,
  `You stayed when you didn't have to, and we thank you.`,
  `We'll remember this for more than one season.`,
  `Our helmets held because you came. Thank you.`,
  `The guild-hall will hear what you did, all of it.`,
]);
spl('call.stray', 'jelly', [
  `That shot hit us. Please mind where you fire.`,
  `You've startled us, and we may sting you for it.`,
  `We weren't in this fight. Please keep us out of it.`,
]);
spl('call.loot', 'jelly', [
  `We have their hold and we're drifting home with it.`,
  `It's aboard. Let the current take us now.`,
  `Loaded, and slowly away.`,
]);
spl('call.retire', 'jelly', [
  `I'm hurt and drifting back to mend.`,
  `My helmet's misting. I'm going wide for a while.`,
  `The coils are empty. Pulling back to fill them.`,
]);
spl('call.regroup', 'jelly', [
  `The charge is back. Drifting in again.`,
  `The charge has reached all of me again, and I'm going back in.`,
  `Mended enough, and full again. Coming round.`,
]);
spl('call.scavenge', 'jelly', [
  `It's drifting and unclaimed, and we'll take it gently.`,
  `There's no one aboard to mind, so we'll tow it home.`,
  `The current brought this to us, and we'll keep it.`,
]);
spl('combat.mayday', 'jelly', [
  `"Please, anyone. They're crowding us and our coils are empty."`,
  `"This is {name|an Oolan hauler}. Raiders on us and a helmet's cracked aboard."`,
  `"We can't run and we can't discharge any more, is anyone near {system|here}?"`,
  `"Mayday. We're losing water from the tanks and they won't stop firing."`,
  `"Any ship. We drift slowly and they know it, so please come quickly."`,
  `"They've cut into the hold and the flooded deck is draining."`,
  `"We've stung two of them and there are more, and we need help."`,
  `"Mayday, from a guild hauler. We'll pay the true price to whoever comes."`,
  `"Our light's gone white in here, and that's fear. Please, anyone who can hear this."`,
  `"They're boarding through the wet lock, and we've young aboard."`,
  `"Raiders in {system|this system}. Our charge is spent and the shields are failing."`,
  `"Please don't make us wait. We can wait for anything except this."`,
]);
spl('combat.lastwords', 'jelly', [
  `"Tell the hall I'll begin again, and I'm not sorry—"`,
  `"The helmet's going. It's cold, and it's very—"`,
  `"We drifted too near. That's all it was."`,
  `"Let the water go to the sea, if there's a sea."`,
  `"I've begun again twice and I'd hoped for a—"`,
]);
spl('combat.assist', 'jelly', [
  `"Tide patrol. Keep your heading and we'll stop their engines."`,
  `"{ship|Vessel}, we're drifting in on your far side, so please don't crowd us."`,
  `"We're coming to help, slowly. Hold them a little longer."`,
  `"Oolan patrol. Stay clear of us when we discharge, and you'll be fine."`,
  `"We've felt your trouble from across the system, and we're here now."`,
  `"Keep your shields up and let them come near us instead."`,
]);
spl('hail.tribute', 'jelly', [
  `"Please stand off. We startle easily, and we'd rather not sting you."`,
  `"{amount} and we'll drift past you and you'll keep your engines."`,
  `"We're sorry for this. Cut your drive, or our charge will cut it for you."`,
  `"We don't want a fight. {amount} is the true price of us passing you by."`,
  `"You're too close, and it's filling the coils. Pay and we'll drift on."`,
  `"It's reached all of us. {amount}, and there's no hurry, but we won't haggle."`,
  `"Stand off. We'll stop your drive if you come nearer, and then we'll be sorry."`,
  `"You can see my light, and I mean this kindly. {amount} and you go on."`,
  `"The guild needs water, and you're carrying credits, so {amount} will do."`,
  `"We'd rather you paid. The charge doesn't care whose ship it stops."`,
]);
spl('hail.surrender', 'jelly', [
  `"We yield. Take the hold, and please leave us the water in the tanks."`,
  `"We're done. Our helmets won't take another hit, and we've young aboard."`,
  `"There's {amount} of cargo aboard and it's yours. You can see my light."`,
  `"Please stop firing. We'll empty the hold and drift away from you."`,
  `"We struck at you without meaning it, and we're sorry, so take what you like."`,
  `"It's reached all of me that we've lost, and the cargo's yours."`,
]);
spl('hail.fuel', 'jelly', [
  `"We're drifting with empty tanks, and the current's taking us nowhere. Can you spare a jump?"`,
  `"We'd wait a season for a pad, but our water won't last that long, so one jump's worth, please."`,
  `"We can't pay much, and we won't pretend to. It's the true amount we have."`,
  `"Our scoop's failed in {system|this system}. We'd be grateful for a jump's worth of fuel."`,
  `"We're stranded, and there's no hurry in us, but the helmets need recharging."`,
  `"A jump's worth would get us to a flooded hall. We'll remember who gave it."`,
  `"We'll stay very still while you come alongside. We won't sting, you can see my light."`,
]);
spl('hail.rumour', 'jelly', [
  `"We drift through a great deal and we hear it all, and the news is free."`,
  `"There's something unclaimed in the drift two jumps back. {amount}, and that's the true price."`,
  `"I've heard a thing at the guild-hall. You can have it for {amount}, and I won't haggle."`,
  `"News from {system|the last system} costs nothing, and the lead costs {amount}."`,
  `"I know where a wreck drifts, and I've told no one yet, so for {amount} it's yours."`,
  `"There's no hurry. Hear the news first, and the lead's there when you're ready."`,
]);
spl('hail.inspect', 'jelly', [
  `"Tide customs. Please cut your drive, and don't come any closer while we look."`,
  `"Hold still. We're inspecting, and it'll take as long as it takes."`,
  `"{ship|Vessel}, stand by. We'll scan your hold slowly and you'll wait."`,
  `"Customs from the guild-hall. Please don't jettison anything, we'll know."`,
  `"Your manifest and our scan don't agree, and our light shows it. Stand by to be boarded."`,
  `"Stay where you are. We startle easily, and an inspection shouldn't end in a sting."`,
]);
spl('hail.fine', 'jelly', [
  `"There's {amount} owed to the Tide. It isn't urgent, but it isn't going away."`,
  `"You owe {amount}. The guild never cuts a late fee, and it's been late a while."`,
  `"{amount} clears your registry with us. We're in no hurry, and we'll wait right here."`,
  `"The fine is {amount}, and it's the true sum. We don't haggle over it."`,
]);
spl('hail.thanks.standing', 'jelly', [
  `"The guild-hall will enter your name, and it'll stay entered for many seasons."`,
  `"We're striking the fine from your registry. You can see my light, I mean it."`,
  `"Tide patrol. What you did is recorded, and the halls will treat you well for it."`,
]);
spl('hail.thanks.gift', 'jelly', [
  `"There's {amount} coming across to you, and there's no hurry about thanking us."`,
  `"We've little to give, but this is the true worth of it, and we'd like you to take it."`,
  `"Our tanks are full again because of you, so here's {amount}, with our light."`,
]);
spl('hail.thanks.friend', 'jelly', [
  `"We'll remember you through more than one season, and maybe past a beginning-again."`,
  `"If you ever come to a flooded hall, ask for us and you'll be let in."`,
  `"It's reached all of me, what you did, and we won't forget it."`,
]);
spl('bar.patron', 'jelly', [
  `An Oolan broker in a dripping suit is still discussing yesterday's contract, and seems content.`,
  `An Oolan underwriter: "You can see my light. The premium's the premium, and I won't move it."`,
  `Someone has turned the lamps down for an Oolan at the far table, whose helmet glows a slow blue.`,
  `An Oolan harbour clerk: "My helmet's been misting all week. I'll have it looked at in a season or two."`,
  `The drinkers look away politely while an Oolan in the wet booth lifts her helmet off.`,
  `An Oolan hauler: "I've begun again once. I remember this port when it was a single pad."`,
]);
spl('rumour.talk', 'jelly', [
  `An Oolan broker: "Never hurry an Oolan price. Wait, and it gets better, but haggle and it's gone."`,
  `An Oolan hauler: "If you crowd one of our ships, it'll stop your engines. We're sorry, but it will."`,
  `An Oolan clerk: "The Rhask come six at a time. If you see one, the others are already there."`,
  `An Oolan underwriter: "A human's price holds until somebody beats it. Ours holds for the season."`,
  `An Oolan harbour pilot: "Tow a cracked helmet to water before anything else, that's all we'd ask of anyone."`,
]);
addNew('log.dock', 'ool', [
  `Docked at {planet|a Tide guild-hall}. The pad crew wear helmets and took their time with the lock.`,
  `{planet|A Tide port}. The floors past the lock are flooded to the knee, so we stayed on the walkways.`,
  `Down at {planet|an Oolan pad}. The fuel price is posted and they won't discuss it.`,
  `Docked, {planet|Tide port}. A harbour clerk has been processing our registry for an hour, and seems pleased with the pace.`,
  `{planet|A Tide guild-hall}. Refuelled. The market board says no haggling, and means it.`,
  `Landed at {planet|an Oolan port}. The bar is half underwater, with a dry booth for visitors.`,
  `{planet|Tide pad}. Contract boards by the lock: the long jobs pay more here, and the rush jobs aren't cut for lateness.`,
  `Docked at {planet|a Tide port} beside an Oolan hauler that has been loading since yesterday.`,
]);
addNew('log.arrive', 'ool', [
  `{system|Tide space}. Oolan ships drift on set lanes here, and we were told to keep our distance.`,
  `Arrived in {system|an Oolan system}. Traffic control answered slowly, and correctly.`,
  `{system|Tide space}. Ocean worlds and gas giants, and guild-halls on most of them.`,
  `{system|An Oolan system}. A patrol drifted past and its light went from green to blue.`,
  `Arrived in {system|Tide space}. Water and medicine are cheap here, and contracts aren't hurried.`,
  `{system|Tide space}. The beacon warns ships not to close on Oolan hulls without hailing first.`,
]);
addNew('call.shock', null, [
  `Too close. We're discharging.`,
  `We're sorry. It went before we could hold it.`,
  `Your engines are out. We're drifting on.`,
  `Their guns are down. Leave them be.`,
  `Coils full. Stand off, please.`,
  `There, it's gone out of us. We didn't mean the size of it.`,
  `Their shields are dark. We won't follow it up.`,
  `You startled us. That's all it was.`,
  `It's done. Let the current take us away.`,
  `We felt you coming too near and the charge went.`,
  `Discharged. Their drive will come back in a while.`,
  `Please don't crowd us again, or it'll happen again.`,
  `We've stopped them. We won't stay to see who comes.`,
  `Sorry. You can see my light, it wasn't meant.`,
  `The charge is spent. Drift on, all of us.`,
  `Everything near us is dark now. Keep going.`,
  `That's their guns quiet. We're not boarding.`,
  `It reached all of me at once, and out it went.`,
  `They're dead in space. Someone else can help them.`,
  `Filling again. Keep them off us until it's full.`,
]);
addNew('hail.shock', null, [
  `"We're sorry. You came too close and it went out of us. Your engines will come back."`,
  `"Please don't take it as an attack. We startle, and then the charge goes."`,
  `"You can see my light, and it's sorry. We're drifting on, and we can't stay to help."`,
  `"Your guns will wake again in a while. Please keep your distance when they do."`,
  `"We didn't choose to stop your shields, and we won't fire on you while they're down."`,
  `"It's reflex, the charge, and we're sorry for it. Drift with care until your drive comes back."`,
]);

// ---- The Mesket
spl('call.taunt', 'lizard', [
  `Colour's up on the whole wing. Come and look at it.`,
  `Hold where you are. This rock's ours and we're not shifting.`,
  `Heaters to full and guns to full, and we're warm now.`,
  `We've waited here since the morning. We can wait while you burn.`,
  `Closing on the {target|big one}. Slowly, the way we like it.`,
  `Engines are warm today, so we're quicker than you'd like.`,
  `Turn round now and we'll forget we saw you.`,
  `You're on the edge of our ground. One step more and we fire.`,
  `This is the warm side of the system, and it's ours.`,
  `Guns out where you can see them, so have a good look.`,
  `We'll sit on your stern all day if we have to.`,
  `The star's behind us and you're squinting into it.`,
  `I'm in no hurry. I'll take your shields a little at a time.`,
  `Our boat's cold and I'm in a foul mood, so don't make it worse.`,
  `Show's over. We're coming in.`,
]);
spl('call.break', 'lizard', [
  `Too cold for this. We're going.`,
  `Let it go. All of it. We're leaving.`,
  `Not worth losing the ship over. We're turning for the star.`,
  `Heater's hit. I'm slowing down. Out.`,
  `We've shown them. That's enough showing. Home.`,
  `Drop what slows us and run.`,
  `I've a clutch at home. I'm not dying over a toll.`,
  `The others have gone. I'm not holding this alone.`,
  `They didn't pay us enough for this, so we're breaking off.`,
  `Hull's cracked and the cabin's cooling. Away.`,
  `No shame in it. Break and run.`,
]);
spl('call.flank', 'lizard', [
  `Spread wide and hold your places. Let it come to us.`,
  `Two on the warm side, two on the dark side. Box the {target|big one} in.`,
  `Keep the star at your backs and close slowly.`,
  `Hold the edge. Make it choose a way out.`,
  `Wide out. Show colour on both sides of it.`,
  `Around the {target|lead ship}, and don't any of you rush in alone.`,
  `Take your place and sit in it, and it'll come to you.`,
  `Pairs. One shows, one shoots.`,
]);
spl('call.cover', 'lizard', [
  `I've got him. Get behind me where it's warm.`,
  `Pull in behind my hull, {friend|neighbour}, and I'll take the hits.`,
  `He's on you. I'm turning to show him my guns.`,
  `Stay close. I'm between you and him.`,
  `Steady. I'm coming across your stern.`,
]);
spl('call.surrender', 'lizard', [
  `We strike. Take the hold and leave us the heater.`,
  `You've beaten us. Cargo's yours, we only want to go home.`,
  `Quarter. We'll drop the lot and go.`,
  `We're done. Don't hole the cabin, it's cold enough.`,
  `Stop firing. We'll give you the hold and lose no sleep over it.`,
]);
spl('call.noquarter', 'lizard', [
  `Then we'll hold this rock till it's our grave.`,
  `So be it. Colour up, all of you.`,
  `No quarter? Then we stay, and you can come and shift us.`,
  `We dropped everything we could. There's nothing left to drop.`,
  `Fine. We've held worse places than this.`,
]);
spl('call.ambush', 'lizard', [
  `Two days lying in the warm. Now go.`,
  `Off the rock, all of you. Take them.`,
  `They flew right past us. Up, all of you.`,
  `Heaters on, guns on. Go.`,
  `We've waited long enough. Show them colour.`,
]);
spl('call.ram', 'lizard', [
  `No guns left. I've still got a hull.`,
  `If I can't go home, you're not going anywhere either.`,
  `Brace. I'm bringing her in.`,
  `Can't outrun you in the cold. Ramming.`,
]);
spl('call.leaderdown', 'lizard', [
  `The {lead|eldest} is gone, and I've the warm seat now.`,
  `We've lost the {lead|leader}. Close up on me and hold.`,
  `Eldest's down. Hold till I say.`,
  `I'm next in the clutch. Form on me.`,
]);
spl('call.dumped', 'lizard', [
  `Take the hold. We'll grow another.`,
  `It's in the pods. We're going home without it.`,
  `Dropped the lot. Let us go.`,
  `There's the cargo. We won't be back for it.`,
  `All of it out the doors, and now let us run.`,
]);
spl('call.respond', 'lizard', [
  `We hear you. Coming in from the warm side.`,
  `Militia boat answering. Hold on, we're slow off the pad.`,
  `Mayday heard. Two boats on their way to you.`,
  `Hold your rock. We're coming.`,
  `On our way. Keep the star behind you if you can.`,
  `Heard you. Heaters up, guns up, we're coming.`,
]);
spl('call.backuphere', 'lizard', [
  `We're here. Where do you want us?`,
  `Militia on station. We'll hold this side.`,
  `Came as quick as the cold let us.`,
  `Four boats in. Point us at something.`,
  `We're in. Give us the warm side and we'll keep it.`,
]);
spl('call.backup', 'lizard', [
  `We're holding, but we need more boats out here.`,
  `Taking fire. Send whoever's warm and fuelled.`,
  `Too many for one rock. Send help.`,
  `Militia wing needs support at this position.`,
]);
spl('call.thanks', 'lizard', [
  `You held your rock for us. Thank you.`,
  `There's a warm seat at our farm when you want it.`,
  `Thank you. We'd have dropped the lot and lost the ship too.`,
  `My eldest will hear your name tonight.`,
  `You came. We won't forget it.`,
  `Come and bask with us at the next port, we owe you that much.`,
]);
spl('call.stray', 'lizard', [
  `That shot hit us. Watch where you point those.`,
  `Mind your fire. We're not in this.`,
  `You hit our boat. Do it again and we answer.`,
]);
spl('call.loot', 'lizard', [
  `Got the cargo. Back to the warm.`,
  `Hold's full. We're off home.`,
  `That'll do us. Running.`,
]);
spl('call.retire', 'lizard', [
  `Heater's out. Pulling back to warm up.`,
  `I'm hit. Back behind the rock for a minute.`,
  `Too cold to fight like this. Falling back.`,
]);
spl('call.regroup', 'lizard', [
  `Warm again. Going back in.`,
  `Coming round. Shields are up and so's the heater.`,
  `Mended enough. On me, all of you.`,
]);
spl('call.scavenge', 'lizard', [
  `No one's come for this one, so we'll have it.`,
  `She's drifting and cold. Might as well take what's warm.`,
  `Lie still and let's see what's aboard.`,
]);
spl('combat.mayday', 'lizard', [
  `"Mayday. Mesket hauler under fire in {system|this system}. We'll drop the cargo if it helps, but they want the ship."`,
  `"Any ship. They've hit our heater and we're slowing, please come quickly."`,
  `"This is {name|a farm hauler}. Raiders on us. We've dumped half the hold and they're still coming."`,
  `"Mayday, mayday. We're a grain boat with one gun and a clutch aboard."`,
  `"Anyone near, please. They've cut our drive and the cabin's going cold."`,
  `"We let them have the cargo and they didn't stop, so somebody help us."`,
  `"Raiders, three of them. We can't outrun them in this cold."`,
  `"Please, any armed ship near {system|here}. We're farm folk with a hold of seed."`,
  `"Mayday. We've no guns worth the name and they're on both sides of us."`,
  `"To the ship nearby: they're taking us apart. There's a warm seat for you at our farm if you come."`,
  `"Mayday. Heater's gone, shields are going. I'd sooner not die cold."`,
  `"This is a Mesket boat. We've dropped everything. They want the hull now."`,
  `"Please. We're stuck in the shade of a moon and they've got us pinned."`,
]);
spl('combat.lastwords', 'lizard', [
  `"Tell my eldest I held the—"`,
  `"It's getting cold in here. It's getting so—"`,
  `"Should have dropped the lot and run."`,
  `"Not the cabin. Not the—"`,
  `"Warm side, I said. I said the warm—"`,
]);
spl('combat.assist', 'lizard', [
  `"Militia coming in, {ship|freighter}. Hold your course, we'll take them off you."`,
  `"We see them. Stay on our side of the star and keep going."`,
  `"Colonial boats answering. They're on our ground now, and they'll leave it."`,
  `"Keep them busy a minute. We're slow out of the cold but we're coming."`,
  `"Hold your rock, {ship|friend}. We're coming in on your warm side."`,
  `"Raiders in sight. Four of us, closing."`,
]);
spl('hail.tribute', 'lizard', [
  `"Toll's {amount}. No hurry. Think it over while we sit here in the sun."`,
  `"We'll want {amount}. Or a bit less, if you're quick about it, and we're not."`,
  `"Cold out today. We'll take {amount} and go and warm up somewhere."`,
  `"I said {amount}. I'll wait. I can sit on this rock a week."`,
  `"The season's been bad, so call it {amount}, and that's lower than I meant to ask."`,
  `"Heave to. We'll talk about the toll when you've stopped."`,
  `"You're crossing our ground. There's plenty of time to name a figure."`,
  `"Stand to. We don't want a fight, we want paying, and we don't mind waiting."`,
  `"We'll take the toll slow and easy. Cut your drive and we'll talk about it."`,
  `"The heater's broken and the crew's cross. Pay something and let us all get warm."`,
  `"We've been out here since spring. A toll, and you're on your way."`,
]);
spl('hail.surrender', 'lizard', [
  `"We strike. Take the hold and leave us the heater. We'll not come back for the cargo."`,
  `"Enough. The cargo's yours. We only want to go home and warm up."`,
  `"Colours down. Dump or take, it's all the same to us, but let the boat go."`,
  `"Quarter. We'll drop everything aboard and you won't see us on this lane again."`,
  `"You've beaten us fair. There's good grain in the hold and it's yours."`,
  `"Hold your fire. We've a clutch-family to get back to, and a rock to hold."`,
]);
spl('hail.fuel', 'lizard', [
  `"Tanks are dry and the cabin's cooling. A jump's worth would get us to a warm pad."`,
  `"We're stranded in {system|this system}, out of the light. Spare us a jump's worth?"`,
  `"No fuel and no heat. One jump's worth, and there's a warm seat at our farm for you."`,
  `"We've sat here three days and didn't mind it till the heater went. Can you spare us a jump's worth?"`,
  `"Out of fuel and getting cold. One jump's worth would do us."`,
  `"We'll pay you in grain, a hold of it. We only need enough fuel to get home."`,
  `"Our scoop's broken and the star here's too dim to fix it by. Could you spare us one jump's worth?"`,
]);
spl('hail.rumour', 'lizard', [
  `"News is free, and the weather's warm on the far side of the lane. The lead's {amount}."`,
  `"I've sat on this station a week and heard plenty. The good part costs {amount}."`,
  `"Free news first. Raiders are wintering two jumps over. The rest is {amount}."`,
  `"I passed a wreck that's not been claimed. {amount}, and I'll tell you where it's lying."`,
  `"Talk's free. A location I'll sell you for {amount}, no hurry."`,
  `"Mesket courier here. I hear things on the slow runs, if you want the news."`,
]);
spl('hail.inspect', 'lizard', [
  `"Militia stop. Cut your drive. We'll be a while, so you may as well get comfortable."`,
  `"Hold your heading. We're looking in your hold before you go on to the farms."`,
  `"Colonial militia. Open up, and don't hurry us, it's cold in this boat."`,
  `"Stand by for search. You're over our ground and we look at everybody."`,
  `"Cut the drive, {ship|freighter}. We'll be quick if you're honest and slow if you're not."`,
  `"Customs stop. The heater's off in my boat, so let's get this done."`,
]);
spl('hail.fine', 'lizard', [
  `"You owe the farms {amount}. Pay it and we'll let you be."`,
  `"There's {amount} against your registry. We've all day to wait for it."`,
  `"{amount} for crossing our ground without stopping, payable now."`,
  `"Fine's {amount}. Pay it and go on, or sit here with us in the cold."`,
]);
spl('hail.thanks.standing', 'lizard', [
  `"Militia. We'll tell the assembly you held your rock out here, and it'll be remembered."`,
  `"That's a fine struck off your registry, and you've earned it."`,
  `"The farms will hear your name. That's worth something on Colonial ground."`,
]);
spl('hail.thanks.gift', 'lizard', [
  `"We've little, but there's {amount} coming across to you, and don't argue."`,
  `"Take a share of the hold. Grain keeps, and you've earned it."`,
  `"There's {amount} on its way, and a warm seat at our farm whenever you're near."`,
]);
spl('hail.thanks.friend', 'lizard', [
  `"You held your rock when we couldn't. Come by the farm. The eldest will give you the warm seat."`,
  `"We'll remember that, all of us. A Mesket doesn't forget who stood with them."`,
  `"Any port of ours, ask for the clutch at Redbank and they'll know your ship."`,
]);
spl('bar.patron', 'lizard', [
  `A Mesket hauler is asleep on the warm stones by the stove, and has been since noon.`,
  `A Mesket farmer: "Cold snap on the far side of the lane. I'm not flying till it lifts."`,
  `A Mesket militia pilot has gone a deep red. The man beside her is moving his stool away.`,
  `A Mesket trader: "I've had a seat by this heater three days. It's been a good three days."`,
  `A Mesket grain hauler: "Dumped the lot to get clear of raiders on the way in, and I'd do it again."`,
  `Two Mesket at the counter have given an old one the seat by the stove without a word.`,
]);
spl('rumour.talk', 'lizard', [
  `A Mesket hauler: "Never do business with one of us before noon, when we're slow and cross."`,
  `A Mesket farmer: "Don't ask to buy land out here. The clutch-families hold it and won't sell."`,
  `A Mesket pilot: "If raiders catch you, drop what you can spare and run. You'll earn the cargo back soon enough."`,
  `A Mesket trader: "Fly the warm lanes if you've a Mesket crew. They'll work twice as well."`,
  `A Mesket militia pilot: "Most of us show colour and leave it there, so don't fire first."`,
]);

// ---- The Rhask
spl('call.taunt', 'raptor', [
  `Hold your course if you like, we're still coming in.`,
  `Pack's on you. Six of us, and we're all hungry.`,
  `Run, go on. We'd rather you ran.`,
  `Port flank again. We've found the soft side there before.`,
  `Crests up. Going in on the {target|big one}.`,
  `We'll eat tonight off that hull.`,
  `Close in. Leader's got the first share, the rest of us take the guns.`,
  `We're testing your screen, same place as last time.`,
  `We're coming in low on your stern, all of us.`,
  `One ship against a pack. Do the sum.`,
  `Turn and run and we'll have you inside a minute.`,
  `Pack-mates, on the drive. I'll see to the guns.`,
  `We've a nest to feed and you're carrying it.`,
  `Engines first. Once it's slow, it's ours.`,
  `Get alongside and don't let her straighten out.`,
]);
spl('call.break', 'raptor', [
  `Pack, break off. We'll find it again tomorrow.`,
  `Too many guns. We're going back to the nest, all of us.`,
  `I'm hit. Pack-mates, don't wait for me, I'm coming.`,
  `It holds its course. Leave it, it isn't running.`,
  `Lead's gone. Pull back and we'll choose another.`,
  `No share in this. Peel off.`,
  `Wrong fence. We'll try the other flank another day.`,
  `Out of this. I'll not lose nest-kin over one hull.`,
  `They're not paying us enough to bleed. Off.`,
  `Break wide, all together. Don't leave anyone behind.`,
]);
spl('call.flank', 'raptor', [
  `Spread wide. Drive the {target|big one} toward the others.`,
  `Two on each side. Don't anyone go in alone.`,
  `Ring it. Close the gap on the stern.`,
  `Pack-mates, port flank. Same as yesterday.`,
  `Fan out and keep it turning.`,
  `Get above it, I'll take below.`,
  `Box the {target|lead ship}. It can't fight all of us.`,
  `Circle and wait for it to bolt.`,
]);
spl('call.cover', 'raptor', [
  `I've got your tail, pack-mate. Keep flying.`,
  `On him. He's not having {friend|my wingmate}.`,
  `Hold steady, nest-kin. I'm coming across.`,
  `Break left, I'll take the one behind you.`,
  `Stay with me. We go home together.`,
]);
spl('call.surrender', 'raptor', [
  `Enough. We strike. Let the pack go home.`,
  `Colours down, all of us. You held course, and that's that.`,
  `We're done. Take the hold and leave us the ships.`,
  `Quarter. I've nest-kin aboard.`,
  `Stop firing. The pack yields.`,
  `You didn't run. We'll not shame ourselves fighting on.`,
]);
spl('call.noquarter', 'raptor', [
  `No quarter? Then we'll all go in together.`,
  `Fine. You'll pay for every pack-mate.`,
  `Then we'll fight to the last of us.`,
  `They won't take us. Crests up, everyone.`,
  `If one of us dies, all of us answer for it.`,
]);
spl('call.ambush', 'raptor', [
  `Now. All of us, out of the dust.`,
  `It's flown right into the ring. Close it.`,
  `Three days we've sat on this flank, and here it comes.`,
  `Go. Take the engines before it bolts.`,
  `Out from the rocks, the whole pack.`,
]);
spl('call.ram', 'raptor', [
  `No guns left. I've still got a hull.`,
  `For the nest. Ramming.`,
  `If I can't eat it, I'll break it.`,
  `Brace, pack-mates. I'm going in the hard way.`,
]);
spl('call.leaderdown', 'raptor', [
  `{lead|The leader}'s down, so I eat first now. Form on me, all of you.`,
  `We've lost {lead|the leader}. On me, all of you.`,
  `Lead's gone. I'm taking the pack.`,
  `{lead|Our leader} is dead. Form up, and we'll avenge it once we're home.`,
]);
spl('call.dumped', 'raptor', [
  `Dumping the hold. Don't break formation, any of you.`,
  `Take it. It's not worth a pack-mate.`,
  `Cargo's out. We're leaving, all of us.`,
  `There's your freight. Let us go home.`,
]);
spl('call.respond', 'raptor', [
  `Mayday heard. The pack's coming.`,
  `Hold your course and don't bolt, we're on our way.`,
  `Ranges patrol. Six of us, two minutes out.`,
  `We hear you. Keep flying straight, it'll confuse them.`,
  `Coming in. We'll take them off your stern.`,
  `Pack's turning to you now. Hold on.`,
]);
spl('call.backuphere', 'raptor', [
  `Pack's here. Where are they?`,
  `On station, all of us. Point us.`,
  `You called. We came together.`,
  `Rest of the pack, arriving. Going in.`,
  `We're here. Which flank do you want?`,
]);
spl('call.backup', 'raptor', [
  `Pack-mates, to me. We're taking fire.`,
  `I need the rest of the pack out here.`,
  `Two of us won't hold it, send the others.`,
  `Calling the pack. This one doesn't run.`,
]);
spl('call.thanks', 'raptor', [
  `You came in. The whole pack owes you.`,
  `We'll remember that. All of us will.`,
  `My nest-kin are alive. Thank you.`,
  `You held course for us. That's a debt.`,
  `The pack won't forget it.`,
  `Thank you. We'll split what we have with you.`,
]);
spl('call.stray', 'raptor', [
  `That hit us. Do it again and the pack answers.`,
  `Watch your fire. That's one of mine you hit.`,
  `You hit a pack-mate. We'll remember.`,
]);
spl('call.loot', 'raptor', [
  `Hold's full. Home, all of us.`,
  `Got it. The nest'll eat this week.`,
  `That'll split nicely. Away.`,
]);
spl('call.retire', 'raptor', [
  `I'm hit. Falling back to the pack.`,
  `Screens are gone. Out on the flank to mend.`,
  `Pulling wide. Keep it busy.`,
]);
spl('call.regroup', 'raptor', [
  `Screens back. Pack, on me again.`,
  `Mended. Same flank, going in.`,
  `All together now. Back in.`,
]);
spl('call.scavenge', 'raptor', [
  `Unclaimed? Then it's the pack's.`,
  `Strip it quick and split it even.`,
  `Dead ship. Take what the nest can use.`,
]);
spl('combat.mayday', 'raptor', [
  `"Mayday. Our pack's scattered and I'm alone out here in {system|this system}, and they know it."`,
  `"Raiders on us. We've hatchlings aboard and only two guns between us."`,
  `"This is {name|a Rhask hauler}. Mayday. They've cut us off from the rest of the pack."`,
  `"Mayday, mayday. We can't outrun them, and our pack-mates are three jumps away."`,
  `"Somebody help. I've lost my wingmate and they're on my stern."`,
  `"Any ship: we'll split our hold with whoever drives them off."`,
  `"We're holding course and we're not running, but we can't hold it long."`,
  `"Mayday. They've holed the drive and my nest-kin are in the aft section."`,
  `"Our escort's gone. Six of them on us, and we're a freighter."`,
  `"Any armed ship in {system|range}. The pack will owe you, every one of us."`,
  `"I'm alone and I shouldn't be. Is anyone out there?"`,
  `"Pirates on us. We'll pay a share each, all of us, whatever it costs."`,
]);
spl('combat.lastwords', 'raptor', [
  `"Pack-mates, go home. Don't come back for—"`,
  `"Tell the nest I didn't run."`,
  `"Avenge it. All of you."`,
  `"Not alone. Not like this, alone—"`,
  `"Feed the hatchlings first."`,
]);
spl('combat.assist', 'raptor', [
  `"Ranges patrol. Hold your course, we're coming in as a pack."`,
  `"{ship|Freighter}, don't bolt. We'll take them off you."`,
  `"Six of us inbound. Keep flying straight and let us hunt."`,
  `"Patrol to the {ship|freighter}: we've got their flank."`,
  `"Coming in on their stern. They won't see us till we're on them."`,
  `"Hold steady. The pack's here."`,
]);
spl('hail.tribute', 'raptor', [
  `"There are six of us around you. Don't run. Pay {amount} and we'll let you walk."`,
  `"You see me. The rest are behind you. Cut your drive and pay the pack, and don't run."`,
  `"{amount}, split even among the pack. The leader's share comes first and we all watch."`,
  `"We've your trail. Hold your course and pay, and we don't chase."`,
  `"Pack toll. {amount}, and the leader'll count it in front of all of us."`,
  `"Don't bolt. If you run, we can't help ourselves."`,
  `"Five ships, one dish. {amount} feeds us all. Send it and you're free to fly on."`,
  `"You held course. Good. Pay the toll and we'll remember you didn't run."`,
  `"Toll's {amount}. It goes to the nest, every credit of it."`,
  `"We're on every side of you, so stand to and pay the pack."`,
]);
spl('hail.surrender', 'raptor', [
  `"We strike. The hold's yours. Let the pack go home together."`,
  `"Enough. Take the cargo and leave us our ships. We're all going home together."`,
  `"You didn't run, and we're beaten. Take what we carry and let us go."`,
  `"Colours down. I've nest-kin aboard and I'll not lose them over freight."`,
  `"Quarter. The hold's worth {amount}, and you can have all of it."`,
  `"We yield. Board us if you must, but don't split the pack up."`,
]);
spl('hail.fuel', 'raptor', [
  `"My pack-mates went on without me and my tanks are dry. Could you spare one jump's worth?"`,
  `"We're dry in {system|this system}. Pass us fuel and the pack will owe you."`,
  `"I'm alone and I've no fuel. I'll split what's in my hold for one jump."`,
  `"Chased a runner too far and burned it all. Can you spare a jump?"`,
  `"Hatchlings aboard and empty tanks. One jump to the nest is all I'm asking."`,
  `"We're a pack of three with one tank between us, and it's empty."`,
  `"Dry tanks. I'll pay you a full share, same as one of my own."`,
]);
spl('hail.rumour', 'raptor', [
  `"News for free. There's a lead too, {amount}, and I'll split it with my pack."`,
  `"We've watched the same flank for a week. I'll tell you where it's soft for {amount}."`,
  `"Courier. I've a trail you'd want. {amount} and I'll give you the scent of it."`,
  `"Heard it from my pack-mates, so it's true. The lead costs you {amount}, split with them."`,
  `"Free word first: raiders on the lane behind me. The rest is {amount} and worth it."`,
  `"We tracked something unclaimed two jumps back. I'll tell you where for {amount}."`,
]);
spl('hail.inspect', 'raptor', [
  `"Ranges patrol. Hold your course and cut your drive, and don't bolt."`,
  `"Patrol stop. Six of us, so don't run. We're looking in the hold."`,
  `"{ship|Vessel}, stand to. Our pack inspects anything that comes through."`,
  `"Ranges militia. Open the hold. You're not in trouble unless you run."`,
  `"Cut your drive. We've been on your trail since the jump point."`,
  `"Stand by for boarding. We're checking every ship on this lane."`,
]);
spl('hail.fine', 'raptor', [
  `"You owe the Ranges {amount}. Pay it now and we'll let you be."`,
  `"{amount}, owed. We followed you three systems for it."`,
  `"Fine's {amount}. It's split among the patrol, and they're waiting."`,
  `"Pay {amount}. Don't run, it'll only make it worse."`,
]);
spl('hail.thanks.standing', 'raptor', [
  `"You came in for one of ours. The Ranges will hear it, from all of us."`,
  `"The patrol's fine against you is struck. You held course for my pack."`,
  `"Your name goes to the great nest. Every pack will know it."`,
]);
spl('hail.thanks.gift', 'raptor', [
  `"We've split what we had. Your share is {amount}, same as any of us."`,
  `"The pack's sending you a share. Don't refuse it, that's an insult."`,
  `"You fed the nest today. {amount} is coming across to you now."`,
]);
spl('hail.thanks.friend', 'raptor', [
  `"You didn't run. Any Rhask who hears that will let you pass."`,
  `"You're as good as pack to us now. Call and we'll come, all of us."`,
  `"My nest-kin are alive because of you, and we'll remember your ship."`,
]);
spl('bar.patron', 'raptor', [
  `A Rhask crew shares one bowl at the long table, and the eldest eats first.`,
  `A Rhask hunter: "Never drink alone. That's how it starts, the going-off on your own."`,
  `A Rhask pilot: "We split the bounty to the last credit. Took us an hour and it came out even."`,
  `Six Rhask at the window table, all facing the door, crests down.`,
  `A Rhask boarder: "They ran. Of course we chased them. You'd have chased them too."`,
  `A Rhask courier is drinking by herself in the corner, and the others leave her a seat.`,
]);
spl('rumour.talk', 'raptor', [
  `A Rhask militia pilot: "Hold your course when a pack's on you. Run and they'll never stop."`,
  `A Rhask hunter: "If you see one of us, the rest are already behind you."`,
  `A Rhask trader: "A pack tests the same flank every day. Change your route now and then."`,
  `A Rhask escort: "Kill one of us and you've a debt with all of us."`,
  `A Rhask bounty hunter: "We respect a ship that doesn't bolt. Ask anyone in the Ranges."`,
]);
addNew('log.dock', 'rha', [
  `Docked at {planet|a Rhask port}. The pad crew came out as a group, six of them, and did everything together.`,
  `{planet|Rhask pad}. Refuelled. Hunting gear is cheap here and the outfitter knows it.`,
  `Down at {planet|a Rhask port}. A patrol pack landed beside us and watched us the whole time.`,
  `Docked, {planet|Rhask port}. The market's small and everybody in it seems related.`,
  `{planet|A Rhask port}. Fast hulls for sale on the yard board, a tenth under list.`,
  `Landed at {planet|a Rhask pad}. The harbour office asked where our pack was.`,
  `{planet|Rhask port}. Nests on every roof, and a crowd at the board when the bounties went up.`,
  `Docked at {planet|a Rhask port}. Missiles and boarding gear on open racks by the lock.`,
]);
addNew('log.arrive', 'rha', [
  `{system|Rhask space}. Thinly settled, and the patrols fly in packs of six.`,
  `Arrived in {system|the Ranges}. A pack shadowed us from the jump point and then let us be.`,
  `{system|Rhask space}. Long empty lanes between the hunting worlds.`,
  `{system|The Ranges}. A patrol pack is sweeping the same flank it swept yesterday.`,
  `Arrived in {system|Rhask space}. Bounty notices on every beacon.`,
  `{system|Rhask space}. Wild country. We're holding a straight course and not hurrying.`,
]);
addNew('call.pack', null, [
  `It's running. All of us, after it.`,
  `Pack, on me. Spread and drive.`,
  `Don't let it reach the jump point.`,
  `Close the ring on its stern.`,
  `It's slowing. Keep at it.`,
  `Wide on both sides and herd it to me.`,
  `Lead eats first. Take the engines.`,
  `It bolted. Good. Chase.`,
  `Stay together, it's trying to split us.`,
  `Pace it, don't overrun. Let it tire.`,
  `Port side's open. Two of you, go.`,
  `Run it down. Everyone who's in at the end gets a share.`,
  `Faster. It's nearly at the edge.`,
  `It's done. Ring it and wait for the leader.`,
]);
addNew('hail.pack', null, [
  `"This is the pack lead. There are {nWord|six} of us around you, so don't run."`,
  `"You ran, and now we're on you. Cut your drive and pay {amount}."`,
  `"Stop bolting. We can't help chasing, and you won't outrun all of us."`,
  `"The whole pack's got your trail. Pay {amount}, split even, and we let you go."`,
  `"You held your course when we closed. Good. Pay the pack and we'll not chase you."`,
  `"We've run you down. Stand to and we'll take the share and leave the ship."`,
]);

// ---- The Sirren
spl('call.taunt', 'avian', [
  `Everyone on the big one, from every side at once.`,
  `Come round from above. The rest of you from below.`,
  `High perch takes the first pass. Then the rest of you.`,
  `Mind the paint. I'd like that hull whole for the nest.`,
  `Stop her engines and leave the rest of the hull alone.`,
  `Close in on all sides. She can't turn to face all of us.`,
  `That's the biggest ship out here, and the flock is going for it.`,
  `I know that hull. You're the one who fired on my sister's flight last season.`,
  `Grey paint, and badly kept, so you won't be missed.`,
  `Guns on her drive. The chicks'll want her in one piece.`,
  `I saw you at the last port, and I've not forgotten the registry.`,
  `Second perch, take her stern, and I'll take the bow.`,
  `We heard you on the open channel, so we've come to see.`,
  `Disable, don't destroy. We're towing this one.`,
  `Wings in. Hit her together, then pull away together.`,
]);
spl('call.break', 'avian', [
  `The lead's gone. Every flight for its own nest.`,
  `First perch is down. Break, all of you, break.`,
  `Too many guns on her. Back to the flock, all of you.`,
  `We're not paid enough to lose feathers over this, so I'm leaving.`,
  `I'm hit. I can't keep my place in the line.`,
  `The season's turning and I'm going south, not dying out here.`,
  `They've broken the formation. Scatter and meet at the nest.`,
  `Losing this. I'll remember your registry for next time.`,
  `Pulling out. Tell the nest we found nothing worth towing.`,
  `My wing's shot through. Heading home while I can still fly.`,
]);
spl('call.flank', 'avian', [
  `Every side at once. Above, below, both beams.`,
  `Spread wide and close on the {target|big one} together.`,
  `Third perch high, fourth perch low, and hold the shape.`,
  `Ring her. Leave her no side that isn't covered.`,
  `Take your places by rank and wait for my call.`,
  `Two on her stern. The rest of you, spread around the bow.`,
  `Keep the line by perch. Close when I say close.`,
  `Mob her. Don't give her a single clear quarter.`,
]);
spl('call.cover', 'avian', [
  `I've got him. Keep flying, {friend|sister}.`,
  `Off your tail in a moment, so hold your line.`,
  `Coming down on him from above. Break left.`,
  `He's on your wing. I see him, I'm on him.`,
  `Stay in formation. I'll take the one behind you.`,
]);
spl('call.surrender', 'avian', [
  `Enough. We strike. Take the hold and leave us the hull.`,
  `We yield. I'll say so to the nest, word for word.`,
  `Colours down. I'm out of my place in the flock anyway.`,
  `Quarter. We'll leave this lane for the season.`,
  `Hold your fire. I've two fledglings aboard on their first flight.`,
  `Done. Take the cargo. I'll remember you spared us.`,
]);
spl('call.noquarter', 'avian', [
  `No quarter? Then the whole flock hears of it.`,
  `Then we fight. I'll not go back to the nest ashamed.`,
  `So be it. Every flight on this lane will know your paint.`,
  `Refused, and remembered. Come and take it.`,
  `Then we go down in formation. All of you, close up.`,
]);
spl('call.ambush', 'avian', [
  `Now. Out of the dark, all of you.`,
  `She's below us. Drop on her together.`,
  `We've waited since dusk for this one. Go.`,
  `Off the perch, every flight, and take her drive first.`,
  `Silent until now. Weapons up, all sides.`,
]);
spl('call.ram', 'avian', [
  `No guns left. I'll fly into her.`,
  `If I can't bring her home, you don't keep her either.`,
  `Wings back. Brace for the hit.`,
  `For the nest. Ramming.`,
]);
spl('call.leaderdown', 'avian', [
  `First perch is gone and I'm next in rank. Form on me, all of you.`,
  `The {lead|matriarch} is down. Second perch has the flock.`,
  `We've lost the lead. Close up by rank, on me.`,
  `I'm highest now. Keep your places and follow me.`,
]);
spl('call.dumped', 'avian', [
  `Take all of it and let us go home.`,
  `The hold's jettisoned. We're leaving the lane.`,
  `There's the cargo. We've chicks to get back to.`,
  `Dropped it. Don't follow us to the nest.`,
]);
spl('call.respond', 'avian', [
  `We heard you. A flight's turning to you now.`,
  `Mayday heard, word for word. On our way.`,
  `Patrol flight answering. Hold on, we're close.`,
  `We have your position. Two minutes, no more.`,
  `Keep calling. We'll follow your voice in.`,
  `Wing is coming. Stay where you are.`,
]);
spl('call.backuphere', 'avian', [
  `The flight is here. Show us where.`,
  `We came as soon as we heard. Where do you want us?`,
  `On station, all perches. Engaging.`,
  `Support in. We'll take the high side.`,
  `Here, and in formation. Point us at them.`,
]);
spl('call.backup', 'avian', [
  `Taking fire. Any flight in hearing, come to us.`,
  `We're short a wing. Call the rest of the flock.`,
  `Too many of them. Requesting support at this position.`,
  `They've outnumbered us. Send whoever's in range.`,
]);
spl('call.thanks', 'avian', [
  `You came. The nest will hear your registry, word for word.`,
  `Thank you. I'll remember this as long as I remember anything.`,
  `We owe you. I'll tell every flight I meet.`,
  `Fine paint on your hull, and finer timing. We thank you for both.`,
  `I said I'd die out here, and I was wrong. Thank you for that.`,
  `Thank you. My matriarch will want to know your name.`,
]);
spl('call.stray', 'avian', [
  `That shot hit us. We'll remember it.`,
  `Watch your fire. You've marked my paint.`,
  `Whose side are you on? That was our wing you hit.`,
]);
spl('call.loot', 'avian', [
  `Got the bright things. Back to the nest.`,
  `Hold's full of shine. Leaving.`,
  `That's enough for the season, so away, all of you.`,
]);
spl('call.retire', 'avian', [
  `Hit, and losing my place. Falling back.`,
  `Out of the line to mend. Close the gap behind me.`,
  `Pulling back. Don't break formation for me.`,
]);
spl('call.regroup', 'avian', [
  `Shields are back. Taking my perch again.`,
  `Back in the line. Where's the flock?`,
  `Mended enough. Coming round to my place.`,
]);
spl('call.scavenge', 'avian', [
  `A shiny wreck, and unclaimed. The flock will have it.`,
  `There's brass on that hulk. Strip it.`,
  `Unclaimed. The nest can use the plating.`,
]);
spl('combat.mayday', 'avian', [
  `"Mayday. Raiders on us in {system|this system}, and I've lost my flight. Any ship that hears this, please."`,
  `"This is {name|a Sirren courier}. I fell behind the flock and they've found me alone."`,
  `"Any ship in hearing: we're a courier and we don't carry guns. They're closing from both sides."`,
  `"Mayday, mayday. Our convoy went south without us and we've pirates on our tail."`,
  `"We're the last of our flight and the shields are at a quarter. Someone answer us, please."`,
  `"I carry mail for the Court. Whoever drives them off will be named there."`,
  `"They're mobbing us. Five of them, all sides. We can't turn fast enough."`,
  `"Mayday. Drive's hit and the nest is three jumps off. We can pay whoever comes."`,
  `"Any armed ship: I've eggs aboard for the nest. Please don't let them take us."`,
  `"This is a courier, Sirren registry. Raiders on us. I'll repeat the position word for word to anyone who asks."`,
  `"We're holed and venting, and I don't want to die alone out here. Is anyone there?"`,
  `"Two raiders on us. Help, and I'll remember your registry the rest of my life."`,
]);
spl('combat.lastwords', 'avian', [
  `"Tell the nest I kept my place in the—"`,
  `"Remember the paint on this one. Remember it."`,
  `"The flock goes on without me. Fly south."`,
  `"I said I'd make the season. I said—"`,
  `"Say my name at the nest, word for word."`,
]);
spl('combat.assist', 'avian', [
  `"{ship|Vessel}, a Sirren flight is with you. Hold your line, we're coming in from above."`,
  `"Patrol flight to the {ship|freighter}: we heard your call, so stay on course."`,
  `"We have them. All perches engaging, every side."`,
  `"Hold your heading, {ship|captain}. Our flight will mob them off you."`,
  `"Aurelian patrol, Sirren flight. Keep your guns off our wings and we'll do the rest."`,
  `"We heard you, word for word, and we're coming in now."`,
]);
spl('hail.tribute', 'avian', [
  `"My flock needs a hull for the nest, and yours is the right size. Give her up and we'll take you to port."`,
  `"Pay {amount} and we'll buy a hull elsewhere. Refuse, and the nest takes yours."`,
  `"The chicks are hungry this season. We'll take your ship, or {amount} so we can buy one."`,
  `"Cut your drive and come over to us. We want the hull, not you. You'll be set down at the next pad."`,
  `"I don't wish you any ill. We need a ship for the nest. {amount}, and we look for another."`,
  `"Your paint's well kept, and that's a pity. Pay {amount} or we tow her home."`,
  `"Say it back to me so I know you heard it: {amount}, and you fly on."`,
  `"The flock has you on every side. Give us the hull and you'll keep your lives."`,
  `"We've a nest to feed before the season turns. {amount} will do it."`,
  `"We're not after your cargo. A ship that size feeds a nest all winter. Strike, and we'll put you ashore."`,
]);
spl('hail.surrender', 'avian', [
  `"We yield. Take the hold, it's all yours. I'll say at the nest that you spared us."`,
  `"Enough. We strike. Let us go and we'll leave this lane until next season."`,
  `"Colours down. I've three young aboard. Take the cargo and let them see the nest."`,
  `"We're done. Everything bright in the hold is yours. I'll remember your registry kindly."`,
  `"Hold your fire. Our lead is dead and we're out of formation, so take what you want."`,
  `"Quarter, please. You've beaten my flight, and the hold is open to you."`,
]);
spl('hail.fuel', 'avian', [
  `"My flight went south without me and my tanks are dry. Could you spare a jump's worth?"`,
  `"We're out of fuel in {system|this system}. One jump would get us back to the flock."`,
  `"Courier here, Sirren registry. I ran dry carrying mail. I'll carry a letter for you free, for a jump's worth."`,
  `"Any ship: we're stranded and the season's turning. A jump's worth of fuel, and I'll remember you."`,
  `"I've missed the convoy and I'm dry. If you can spare fuel, I'll pay what I have."`,
  `"Dry tanks and three fledglings aboard. One jump, please. Your registry will be said at our nest."`,
  `"I'll repeat my position so you have it exactly. We're dry and alone, and we need a jump's worth."`,
]);
spl('hail.rumour', 'avian', [
  `"Songbird flight, carrying news. The news is free. A lead worth having is {amount}."`,
  `"I heard something two ports back, word for word. I'll tell it for {amount}."`,
  `"I carry the mail and I listen. News costs nothing, and the lead is {amount}."`,
  `"I saw something unclaimed and shiny, two jumps back. {amount} and I'll tell you where."`,
  `"News from {system|the last port}, free. There's a location as well, for {amount}."`,
  `"An owl told me this at night, and owls don't repeat themselves. {amount} for it."`,
]);
spl('hail.inspect', 'avian', [
  `"{ship|Vessel}, cut your drive. You're selected for search, and I'll note what you say word for word."`,
  `"Aurelian patrol. Hold your heading and open the hold, and I'll be quick about it."`,
  `"Your manifest and our scan disagree. Stand by to be boarded."`,
  `"Customs stop. Don't jettison anything. We see what leaves a hold."`,
  `"I've seen your registry before, at another port. Open the hold for us, please."`,
  `"Stand to for inspection. Say what you carry, and I'll say it back to you."`,
]);
spl('hail.fine', 'avian', [
  `"There's a fine against your registry: {amount}. It's recorded, and it's owed."`,
  `"You owe {amount}. It was said at Court, so it stands until it's paid."`,
  `"Collection. {amount}, payable now, and I'll strike it from the record."`,
  `"I remember your registry from the last stop. {amount} is still unpaid."`,
]);
spl('hail.thanks.standing', 'avian', [
  `"Your name will be said aloud at Court, word for word as I heard it, and that is a commendation."`,
  `"I'm striking the fine against your registry, and you've earned that."`,
  `"I'll speak for you to my matriarch, and she sits on a high perch."`,
]);
spl('hail.thanks.gift', 'avian', [
  `"There's {amount} coming across to you. The nest pays its debts."`,
  `"Take this, {amount}, from the flock. We'd have been towed ourselves without you."`,
  `"I found something bright on the last wreck. It's yours now, for what you did."`,
]);
spl('hail.thanks.friend', 'avian', [
  `"I'll remember your registry for as long as I live. There's a place at the edge of our nest for you."`,
  `"I said I'd repay you, and you heard me say it, so it's on record now."`,
  `"You came back for one left behind. The whole flock will hear of that."`,
]);
spl('bar.patron', 'avian', [
  `A Sirren courier: "I've three letters for this port and none of them are for me, same as every port."`,
  `A Sirren crow-flight trader: "I'll buy that brass button off your coat. Name a price for it."`,
  `A Sirren in a good coat takes the highest stool at the bar, and the one already there moves without being asked.`,
  `A Sirren officer: "He said 'next week'. I heard him say it. I'll hold him to it."`,
  `An owl-flight pilot sits by the window in the dark corner and hears every table in the room.`,
  `A Sirren songbird courier: "Flights are going south early this year. The ports up the lane will be quiet."`,
]);
spl('rumour.talk', 'avian', [
  `A Sirren courier: "Don't promise one of us anything you can't do. We'll remember it word for word."`,
  `A Sirren crow-flight trader: "If you've fired on a crow, change your paint. She'll know you for years."`,
  `A Sirren pilot: "A flock goes for the biggest ship. Fly small, and they'll let you by."`,
  `A Sirren steward: "Don't touch anyone's feathers. Not a hand on the shoulder, nothing."`,
  `A Sirren songbird courier: "If you're taken in tow, call for help. The lines can be cut."`,
]);
addNew('call.tow', null, [
  `Lines on her. Bring her home.`,
  `She's dead in space. Hook the bow and the stern.`,
  `Gently. The nest wants her whole.`,
  `Tow's fast. Turn for the nest.`,
  `Keep their escorts off the lines.`,
  `All of you, pull together. She's heavy.`,
  `Steady speed. Don't snap the lines.`,
  `Third perch, watch the tow. The rest of you, cover us.`,
  `Good hull. That's the nest fed through the winter.`,
  `If they try to cut the lines, mob them.`,
]);
addNew('call.nest', null, [
  `The nest is raided. Everyone back.`,
  `Drop the tow. The young come first.`,
  `They're at the nest. Every flight, turn home.`,
  `Get between them and the chicks.`,
  `Leave the hulk. The nest is under fire.`,
  `All perches, home. Now.`,
]);
addNew('hail.nest', null, [
  `"We're towing you to the nest. Don't fight the lines and you'll be set down unhurt."`,
  `"I've chicks to feed and your ship is the right size. I wish you no harm."`,
  `"Pay {amount} and we'll cut you loose. The nest can buy another hull."`,
  `"You'll be put ashore at the nest's port with your crew. The hull stays with us."`,
  `"The flock has your hull on the lines. Sit quiet and we'll set you down at a pad."`,
  `"You can keep the cargo. The nest wants the hull, and only the hull."`,
]);

// ---- The Tolm
spl('call.taunt', 'crust', [
  `That's good plate on the {target|big one}, and I want it whole.`,
  `Coming in on your quarter. Not your bow, your quarter.`,
  `Hold still. I'm measuring you.`,
  `I've counted your guns. I've more.`,
  `Mind the bays, lads. They're worth more than the crew.`,
  `You've a sound hull. It'll fit me better.`,
  `Sideways on. Make her turn to find us.`,
  `I'll take the stern plate first. It always comes off clean.`,
  `We outweigh you. You can see that.`,
  `Shoot the drives, not the frame. The frame's coming home with me.`,
  `That hull's bigger than mine. I want it.`,
  `Lost a turret last week. Still got three, all on you.`,
  `Two knocks before we come in, and that was the first.`,
  `Don't run. It scratches the plating.`,
  `I've a wall at my back and you in front of me.`,
]);
spl('call.break', 'crust', [
  `She's bigger than she looked. Off.`,
  `Lost a claw-mount. It'll grow. We're leaving.`,
  `Too heavy for us. Back to the reef.`,
  `No pay, no plate. I'm out.`,
  `Boss is gone. Every shell for itself.`,
  `They've got the weight on us, so sideways and away.`,
  `Hull's cracked through. I'm not going soft out here.`,
  `Three of them and one of me. That's not a fight, that's salvage.`,
  `Not worth a new shell. Breaking off.`,
  `Turret's gone, drive's half gone. Home.`,
]);
spl('call.flank', 'crust', [
  `Go round her side. Never the front.`,
  `Spread wide and come at the {target|big one} crabwise.`,
  `Two on the stern plate, two on the bays.`,
  `Pin her against the rock. Don't give her open space.`,
  `Get under her. The belly plate's thinnest.`,
  `Both quarters. Make her guns choose.`,
  `Box the {target|big one} in and keep her still.`,
  `Wide on the left. I'll take the soft side.`,
]);
spl('call.cover', 'crust', [
  `I've got your back. Put your stern to me.`,
  `Get behind my plate, {friend|shell-mate}.`,
  `He's on you. I'm coming in on his side.`,
  `Stay close. I'm thicker than you.`,
  `Turn your good side to them and I'll take the other.`,
]);
spl('call.surrender', 'crust', [
  `Enough. You're the bigger shell.`,
  `We strike. Take the plate, leave us the frame.`,
  `Colours down. I know when I'm outweighed.`,
  `Stop. Take the bays. We'll grow the rest back.`,
  `You win. Don't crack the frame, it's all we live in.`,
  `Quarter. I'll show you the good fittings myself.`,
]);
spl('call.noquarter', 'crust', [
  `Then I'll take some of your plate with me.`,
  `Fine. Backs to the wall, all of you.`,
  `No quarter? Then we're not soft either.`,
  `We'll grow back the claws. You won't.`,
  `Come and get it. Mind the turrets.`,
]);
spl('call.ambush', 'crust', [
  `Out from the rock. Now.`,
  `They came straight past us. Take them sideways.`,
  `Off the wreck and onto her. Go.`,
  `Go. We've waited two days under this reef for that hull.`,
  `Out of the debris. Hit the bays first.`,
]);
spl('call.ram', 'crust', [
  `No guns left. Still got a good shell.`,
  `Brace. I'm coming in claw first.`,
  `My plate's thicker than yours. Let's see.`,
  `Ramming. Mind your own frame.`,
]);
spl('call.leaderdown', 'crust', [
  `Form on me. The boss is cracked open and I'm biggest now.`,
  `We've lost {lead|the leader}. Next shell up, that's me.`,
  `{lead|Lead}'s gone. On me first, and I'll have his berth after.`,
  `Close on me. Big one's down and the queue moves up.`,
]);
spl('call.dumped', 'crust', [
  `Take the cargo. We never wanted it.`,
  `Hold's open. It's only freight. Leave the ship.`,
  `There's the cargo. You can keep it, we're keeping the plate.`,
  `Pods away. Don't touch our bays.`,
]);
spl('call.respond', 'crust', [
  `Holds patrol. Coming. Keep your plate to them.`,
  `We hear you. Put a rock at your back if there is one.`,
  `On our way. Don't let them near the bays.`,
  `Patrol responding. They'll strip you if you stop, so keep moving.`,
  `Heard. Two boats coming. Stay heavy.`,
  `Coming in on their side. Hold on.`,
]);
spl('call.backuphere', 'crust', [
  `We're here. Point us at the big one.`,
  `Patrol on station. Plenty of plate for everyone.`,
  `Coming in sideways. Where do you want us?`,
  `You called. We brought weight.`,
  `On scene. That wreck's ours after, mind.`,
]);
spl('call.backup', 'crust', [
  `Outweighed here. Send something heavy.`,
  `Patrol under fire. Any boat, come.`,
  `They're bigger. I need another shell beside me.`,
  `Taking fire on the plate. Requesting support.`,
]);
spl('call.thanks', 'crust', [
  `You kept my shell whole, and I won't forget that.`,
  `Thanks. Good plating on you, and you used it for us.`,
  `Thanks. I'd have been salvage in another minute.`,
  `Owe you. Come to the Holds and ask for the reef I'm on.`,
  `Thank you. They'd have stripped us to the frame.`,
  `You stood in front. That's a debt.`,
]);
spl('call.stray', 'crust', [
  `That was my plate. Watch it.`,
  `You hit my stern. I'll remember the dent.`,
  `Wrong shell. We're not in this.`,
]);
spl('call.loot', 'crust', [
  `Got the bays out. Running.`,
  `Plate's aboard. Back to the reef.`,
  `That's enough fittings. We're off.`,
]);
spl('call.retire', 'crust', [
  `Plate's thin on this side. Turning the other to you.`,
  `Lost a turret. Pulling back to the rock.`,
  `Backing off. I need a wall behind me.`,
]);
spl('call.regroup', 'crust', [
  `Shields are back. Going in again, sideways.`,
  `Mended enough. The plate'll hold.`,
  `Turned my good side round. Back in.`,
]);
spl('call.scavenge', 'crust', [
  `No one's claimed her. She's ours.`,
  `Still warm, and good plate on her. Mine.`,
  `Wreck's here. I'm cutting.`,
]);
addNew('call.strip', null, [
  `Bays first. Then the plate.`,
  `Cut along the seams. I want every sheet whole.`,
  `Leave the cargo. Take the drive housing.`,
  `That turret mount's good. Unbolt it, don't cut it.`,
  `Stern plate's mine. You can have the bow.`,
  `Mind the frame. We might want that too.`,
  `Pull the shield emitters. They sell at the Holds.`,
  `Two knocks on the hull and in, then strip the forward bays.`,
  `Don't waste it. Every sheet goes in the hold.`,
  `Good bays on her. Better than ours.`,
]);
addNew('call.salvage', null, [
  `A wreck. All boats in, it's ours.`,
  `Still warm. Strip it before the others come.`,
  `Hull's sound. Take all of it.`,
  `I saw her first. My claim.`,
  `Plate's not even scorched. Lovely.`,
  `She's Holds salvage now. Put a beacon on her.`,
  `Someone else is coming for her. Cut faster.`,
  `Clear the guns off her and we'll tow the frame.`,
  `Cut her up. That's a good shell going to waste.`,
  `Mark her. Mine by right of first cut.`,
]);
addNew('hail.strip', null, [
  `"Stand to and we'll take the plate off cleanly. Fight and we'll take it off messily."`,
  `"Your bays and your stern plate. The rest of the ship stays yours."`,
  `"I've looked your hull over. Pay {amount} and keep it, or we'll cut what's worth that much."`,
  `"We don't want the freight. Open the bay doors and let my cutters in."`,
  `"Cut your drive. My cutters are coming over for the bay fittings, nothing else."`,
  `"That hull's better than mine. I'll take the forward plate and you can keep flying."`,
]);
spl('combat.mayday', 'crust', [
  `"Mayday. Tolm hauler, plate's cracked and they're cutting at the bays."`,
  `"Any armed ship. They're stripping us while we're still aboard."`,
  `"Raiders on {name|us} in {system|this system}. We've lost two turrets and the drive's going."`,
  `"I've no wall at my back out here. Someone come and be one."`,
  `"Mayday. They outweigh us three to one. We can't make the reef."`,
  `"They're after the hull, not the cargo. Any ship, help us keep it."`,
  `"We're shell-down and losing plate. Come quick or come for the wreck."`,
  `"Salvage crew under attack. We'll split the wreck with whoever helps."`,
  `"Help. They know I'm moulting and can't fly her properly."`,
  `"Mayday. Two boats on us, and they didn't knock."`,
  `"This is {name|a salvage boat}. They've holed the forward bay. Is anyone near enough to help?"`,
  `"Raiders are cutting at our frame. Any patrol, any ship, please."`,
  `"Our turret's gone and the plate's going. Anyone with guns, we'll pay in fittings."`,
]);
spl('combat.lastwords', 'crust', [
  `"Frame's going. Tell them I had good plate—"`,
  `"Don't let them strip the—"`,
  `"Should've backed off when she looked bigger."`,
  `"Somebody take the shell. Don't waste it."`,
  `"Not like this. Not soft—"`,
]);
spl('combat.assist', 'crust', [
  `"Holds patrol coming in on your side. Keep your plate to them."`,
  `"{ship|Hauler}, stay heavy and on course while we take them sideways."`,
  `"Patrol here. Raiders always back down from weight, and we've weight."`,
  `"Coming in under them. Keep them busy on your bow."`,
  `"Tolm patrol to the {ship|ship}: hold your course, we're cutting them off you."`,
  `"We've got them. Don't chase. Let them run into us."`,
]);
spl('hail.tribute', 'crust', [
  `"That's good plating. We'll have the stern sheets, and you keep the rest."`,
  `"Open your bays and we'll unbolt what we want. You keep your cargo, we don't want it."`,
  `"Pay {amount} or we take that much in plate, and I'd rather the plate."`,
  `"Heave to. We'll have two turret mounts and your forward bay fittings."`,
  `"We outweigh you and you can see it. Pay {amount} and go on your way."`,
  `"I don't want your freight. Your drive housing, though, that I want."`,
  `"Toll's {amount}. Short on credits? We take plate at a fair rate."`,
  `"Cut your drive. My cutters take the shield emitters, then you're free."`,
  `"Plating off the port side and we're square. It'll grow back on a ship like yours, almost."`,
  `"You're in our hole. {amount} to pass, or leave us a bay."`,
  `"Stand to. My people'll knock twice and come aboard for the fittings and nothing else."`,
]);
spl('hail.surrender', 'crust', [
  `"Enough. You're the bigger shell. Take the plate in our hold and let us go."`,
  `"We strike. There's salvage aboard worth {amount}, all of it yours."`,
  `"Colours down. Take the bays, just don't crack the frame."`,
  `"You outweigh us. We knew it and fought anyway, and the hold's yours."`,
  `"Quarter. We'll leave you everything we cut today."`,
  `"Hold fire. I've a crewmate moulting below and she can't take another hit."`,
]);
spl('hail.fuel', 'crust', [
  `"We're dry in {system|this system} with a hold full of plate. Fuel for a jump and you can pick a sheet."`,
  `"Out of fuel and out in the open. A jump's worth would get us to a rock."`,
  `"Tanks are empty. I'll pay you in fittings, they're good ones."`,
  `"Drive's fine, tanks aren't. One jump, and you can have salvage rights on the next wreck we find."`,
  `"We sat too long on a wreck and burned it all. Have you any fuel to spare?"`,
  `"I'm moulting soon and need to be home before it. Can you spare one jump's worth?"`,
  `"Dry and drifting. Spare a jump and I'll mark you a wreck worth more."`,
]);
spl('hail.rumour', 'crust', [
  `"I know where there's a wreck that's still uncut. {amount} and the bearing's yours."`,
  `"News is free: raiders on the lane. Where the good salvage is costs {amount}."`,
  `"Fresh wreck two jumps off, plate still on. {amount} buys you the place."`,
  `"I passed a hulk with her bays intact, and I'm too full to go back. It's yours for {amount}."`,
  `"Holds gossip, free. A real lead, {amount}, said once."`,
  `"There's a dead freighter on a quiet rock. Pay {amount} and I'll give you the bearing."`,
]);
spl('hail.inspect', 'crust', [
  `"Holds patrol. Cut your drive. We look at the hull, not the hold."`,
  `"Stand to. We're checking your plate isn't ours."`,
  `"Inspection. We'll see if there are Holds salvage marks on your fittings."`,
  `"Patrol stop. Two knocks and we come aboard, so open the bays."`,
  `"Hold still. That turret mount looks like one we lost."`,
  `"Holds inspection. Show us where your bay fittings came from."`,
]);
spl('hail.fine', 'crust', [
  `"You owe the Holds {amount}. Pay it, or pay it in plate."`,
  `"Fine on your registry, {amount}. We'll take credits or fittings."`,
  `"You cut a Holds wreck without a claim, and that costs {amount}."`,
  `"We don't ask twice. Pay the {amount} you owe and go."`,
]);
spl('hail.thanks.standing', 'crust', [
  `"You stood in front of a Holds boat. The Holds will know your hull."`,
  `"Patrol here. Fair's fair, so I'm striking a fine off your registry."`,
  `"I'll tell the yard bosses about you. They remember a good shell."`,
]);
spl('hail.thanks.gift', 'crust', [
  `"Salvage rights on that wreck are yours. Among us that's worth more than {amount}."`,
  `"Have a sheet of our best plate. It's coming across to you now."`,
  `"{amount} coming over. And the bay fittings off the raider, if you want them."`,
]);
spl('hail.thanks.friend', 'crust', [
  `"You kept our shell whole. There's a booth for you at any reef I'm on."`,
  `"I'll remember that hull. Knock twice at the Holds and say my reef."`,
  `"That's a debt, and we pay our debts. Come and find us at the Holds."`,
]);
spl('bar.patron', 'crust', [
  `A Tolm welder: "Saw a hull on the pad with six good bays. I'd queue a week for that."`,
  `Two Tolm in the corner booth, backs to the wall, comparing the size of their last shells.`,
  `A Tolm salvager: "Don't knock on that booth. She's moulting next week and short with everyone."`,
  `A Tolm hauler knocks twice on the bar before ordering, and orders the same thing as yesterday.`,
  `A Tolm deckhand: "Lost a claw on the last job. I'm pleased, it's coming back thicker."`,
  `A Tolm captain is looking at everyone's ship through the window, one at a time.`,
  `A Tolm yard boss: "Biggest hull in the yard moved out today. Whole queue moved up one."`,
]);
spl('rumour.talk', 'crust', [
  `A Tolm salvager: "If you've seen a wreck, someone else has seen it too, so be quick."`,
  `A Tolm welder: "Fly near a reef with your bays open and every crew on it will notice."`,
  `A Tolm hauler: "Most of the time a Tolm crew turns off if you show them you're bigger."`,
  `A Tolm deckhand: "Don't call anyone soft in a Holds bar. That's how you lose a booth."`,
  `A Tolm yard boss: "Bay fittings are cheap at the Holds. Don't ask where they came from."`,
]);
addNew('log.dock', 'tol', [
  `Docked at {planet|a Tolm reef}. The pad is cut into the rock and every berth has a wall behind it.`,
  `{planet|Holds yard}. Refuelled. Two Tolm walked round the hull before they said hello.`,
  `Down at {planet|a Holds reef}. The dock crew looked at the plating, not the hold.`,
  `Docked, {planet|Holds port}. The market is salvage, sorted by size, and the bay fittings are cheap.`,
  `{planet|A Tolm salvage yard}. Wrecks on every pad but ours, all of them being cut.`,
  `Landed at {planet|a Holds reef}. The dock crew knocked twice on the hull before they hooked up the fuel.`,
  `{planet|Holds pad}. A yard boss offered to buy our stern plate and we said no.`,
  `Docked at {planet|a Tolm reef}. The bar is all booths and every one of them is full.`,
]);
addNew('log.arrive', 'tol', [
  `{system|A Holds system}. Barren rock and salvage yards. The reef patrol is sitting in the debris.`,
  `Arrived in {system|Tolm space}. Three wrecks on the scanner, all with cutters on them.`,
  `{system|A Holds system}. A Tolm patrol looked us over at the jump point and let us through.`,
  `{system|Holds space}. The lanes run between reefs. Every rock has a boat parked against it.`,
  `Arrived in {system|a Tolm system}. A queue of hulls at the yard, waiting to trade up.`,
  `{system|A Holds system}. Quiet lanes, and a lot of plate drifting near the jump point.`,
]);

// ======================================================================================== renown
// The captain's name runs ahead of her (docs/PROGRESSION.md §10, sim.js renownArrive .. renownDefeat). Each people meets
// a famous captain the way its animal would: a Tolm wants her hull for a shell, a Rhask pack wants the glory of the hunt,
// a Sirren flock wants her flagship for the nest, a Kessin wing wants her entered properly, an Oolan drifts toward the
// light and stings for her, a Mesket gives her the warm seat, and a human wants a cut.
// These are log lines: the log carries no face, so the speaker is in the text, in the reporter's past tense, and each
// line is one person, rolled from the cast tables (.ev-idle-work/lore/r5/rolls.txt) before it was written.
// Keys (people = the sim's species key; human is the fallback):
//   renown.greet.<people>            a port that loves her greets her          { planet, gov, word } (by word: legend)
//   renown.<people>.call|cut|arrive  a raider's backup call, cut, answered     { name, n }   (the Oolan never call)
//   renown.lost.<mood>               word goes round that she lost a fight     { name, word }  love respect wary fear hate
//   nemesis.risen                    the pirate who beat her is a name now     { name }
//   nemesis.taunt.famous             that pirate hails her on sight            { name, ship, system } + speaker (a hail)
//   renown.<people>.<act>.<mood>     the renownAct fx, once the sim logs them  { name, n, system }
//     flee.fear (all but the Rhask), seek.<fear|wary|respect|love> (crust: the shell; raptor: the glory),
//     salvage.love (crust), fuel.love (avian), sting.love (jelly), warn.love (lizard), scatter.hate (all seven)
//     yield.fear (all but the Rhask; their hail is hail.surrender), cold.fear (lizard), shadow.hate (all seven)
//   renown.<people>.volunteer.love   a hire offer from a volunteer, in a bar that loves her   { name, hull, amount }

// ---- a port that loves her
K['renown.greet.human'] = { by: 'word',
  legend: [
    `There was a book running at {planet|the port} on where we'd be in a year. The bookmaker, sharpening a knife on the counter, showed us the odds and asked us flatly for a hint.`,
    `A smuggler sitting on a crate at {planet|the port} said half the haulers on the lane now quote their rates against ours. "I've had to put mine up. I'm not pleased about it."`,
  ],
  _: [
    `The pad boss at {planet|the port} bellowed up at the lock: "I've been chalking your ship's name on crates all month. Adds a tenth to the price. I owe you a drink."`,
    `A broker was waiting at the foot of the ramp at {planet|the port}. "Three buyers. Well. Two. The third's thinking. They all want to say they dealt with you."`,
    `The chandler at {planet|the port} showed us her list: who pays, who's late, who matters. We were third. "Don't lose that ship. I've ordered stock on the strength of you."`,
    `An old liner steward stopped us on the pad at {planet|the port}. He'd worked out our last run's takings from bar talk alone, and he was within a few hundred, and very pleased with himself.`,
    `A man on the concourse at {planet|the port} was selling recordings of our hails, two credits each. He offered us ten in the hundred before we'd asked.`,
    `A young tailor at {planet|the port} was selling scarves in our hull colours, and asked in one breath whether we'd stand by the rack for an hour. She named a fee and then knocked a bit off it.`,
  ],
};
K['renown.greet.insect'] = { by: 'word',
  legend: [
    `"Your file at the first hive runs to twelve dozen pages," the Kessin registrar at {planet|the port} said softly. "A full brood of pages. I've only seen that for our own."`,
    `A Kessin at {planet|the port} who is writing a history of the lane asked to list us in it, in order of use. "Near the front. I'm on chapter two, so there's no hurry."`,
  ],
  _: [
    `Imrit Ostra-Six, harbour office, {planet|the port}, met us at the lock. She said we'd been entered as useful in four reports, and that the fee was paid, by the office.`,
    `"Twelve of my shift asked to unload you," the Kessin foreman at {planet|the port} said. "There are twelve on my shift." Then he went back into the hold before we could answer.`,
    `The Kessin pad warden at {planet|the port} read us our roster entry from the first fee to the last fight. "They've written useful. I'll write it too, once I've watched you a while."`,
    `At {planet|the port} a Kessin clerk pressed a dried flower into the fold of our landing papers. It's done at the hive for the listed, she said quickly, and laughed at herself for saying it.`,
    `The Kessin fuel office at {planet|the port} had filled our tanks before we asked and charged it to the hive. "The hive keeps its useful ships fed. There's a form. I'll do the form."`,
    `A Kessin loader at {planet|the port} read our record off the board in the harbourmaster's voice: "Entry, useful. Entry, useful. Entry, very useful." Then in her own: "That's more than I've got."`,
  ],
};
K['renown.greet.lizard'] = { by: 'word',
  legend: [
    `The eldest of the Ochreridge clutch spent most of a cold day coming down to {planet|the port} to give us the warm seat at her own table. She keeps a list of who has had it. Ours is the fourth name.`,
    `At {planet|the port} a Mesket schoolteacher had her class sing us a song about holding a rock through the cold. She said it was for us, then that it was an old song, and couldn't look at us during the second verse.`,
  ],
  _: [
    `A Mesket in two coats met us on the pad at {planet|the port}. Weather first: cold, getting better. Then, shyly, that she teaches the clutch-children and had told them about us. "You hold your rock. That's what I told them."`,
    `The Mesket harbour keeper at {planet|the port} gave up the warm seat by the heater for us, which they do for the eldest or an honoured guest, and went back to sleep on the cold stool by the door.`,
    `"Warm day! Warm day, and you're here," a Mesket hauler at {planet|the port} said, too loud, counting our crates down the ramp. "Seven. Eight. I told everyone you'd come. Nine."`,
    `It was cold at {planet|the port} and the Mesket pad crew were slow and short with everyone. All four still came out to see us in. One said, "Wait till noon. We'll be civil by noon."`,
    `A Mesket militia pilot at {planet|the port} flushed red down her throat when she saw our hull. She told us to ignore it, and that we hold our rock, and flushed redder.`,
    `"My clutch has held Kilnrock since before the Colonies had a name," a Mesket barked at us in the {planet|port} bar, "and I'd give you a corner of it." He meant it, and left his drink unfinished.`,
  ],
};
K['renown.greet.raptor'] = { by: 'word',
  legend: [
    `The Rhask at {planet|the port} had brought a whole nest of hatchlings down to the pad to look at our hull. The welder minding them said, out of breath, that they'd be telling it until they were grown.`,
    `"First share at any table in the Ranges," a big Rhask announced at {planet|the port}, slowly and too loud. "That's yours now. I'd eat quick. The rest of us are hungry."`,
  ],
  _: [
    `A Rhask at {planet|the port} wanted to hear about the time we didn't run. Which time, we asked. "Any. I'm making a song, sort of, for the hatchlings. You held, and they..." He lost the thread and wandered off happy.`,
    `The Rhask pad crew at {planet|the port} set out one dish for all of us, theirs and ours, and waited for us to eat first. That's the leader's place. Their foreman told us to stop being polite and eat.`,
    `"Pack-mate," the Rhask customs officer at {planet|the port} said, very quietly, and stamped us through without the search. "Don't tell the civilians I said that."`,
    `A Rhask at {planet|the port} told us loudly that she'd bet against us twice, lost twice, and was done betting. "You hold your course. My pack's sick of hearing about it."`,
    `Three Rhask hunters at {planet|the port} asked to fly our next run for no share, which is how a Rhask asks to join a pack. We said we'd think about it. They waited by the ramp until we launched.`,
    `"You don't run," mumbled the Rhask on the fuel line at {planet|the port}. "I've told my nest-kin." He filled the tanks and charged us half.`,
  ],
};
K['renown.greet.avian'] = { by: 'word',
  legend: [
    `At {planet|the port} the whole Sirren flight came out onto the gantries to see us land, every perch in order, highest first. An old mechanic at the bottom said they'll still be telling it when his chicks have chicks.`,
    `A Sirren matriarch at {planet|the port} told us her nest had struck our ship off its towing lists for good. "The chicks wanted you. I said no. I don't say it often."`,
  ],
  _: [
    `A Sirren courier at {planet|the port} said back to us, word for word, something we'd said on an open channel three systems ago. She'd had it from someone who had it from someone else, and not a word was out of place.`,
    `The Sirren steward at {planet|the port} noticed our paint before the lock was open, liked it, and said so twice. Then she offered us a perch in the upper gallery, which isn't hers to offer, and wouldn't hear otherwise.`,
    `"My chicks have your ship's name," a Sirren dock hand at {planet|the port} said. "Not the ship. The name. They shout it at each other all day." He sounded tired and proud.`,
    `A Sirren at {planet|the port} turned his good side to us and asked us to say our ship's name again. Then he said it back three times, exactly, the way they do with a thing that is to be kept.`,
    `The Sirren clerk at {planet|the port} studied our paint for a long time. "Better than last time. They speak of you at the aerie. Touch up the stern stripe."`,
    `A Sirren mechanic at {planet|the port} said the high perches talk about our ship at the aerie, and he wanted the story straight so he could tell it right. He made us start again twice.`,
  ],
};
K['renown.greet.crust'] = { by: 'word',
  legend: [
    `An old Tolm at {planet|the port} told us, quite gently, that there's already a queue for our hull when we're done with her. Sixty long, by size. He's eleventh, and he's been eating to move up.`,
    `A Tolm miner at {planet|the port} asked, hoarsely, if he might touch our plating. He knocked twice first. "Never knocked on a shell like this," he said, "and I don't expect to again."`,
  ],
  _: [
    `A Tolm at {planet|the port}, eating something out of its shell, knocked twice on our stern plate and asked for first claim on her when we're done with her. "Said once. That binds, with us."`,
    `The Tolm yard boss at {planet|the port} ordered her whole crew out to look at our plating, and told them that's what a proper shell looks like. Then she laughed and said she'd moult early to grow into one.`,
    `A Tolm welder at {planet|the port} chalked a claim mark on our stern plate while it was still cooling. "Only a wish," he said quickly. "It's what we do for a hull we admire. Wipe it off if you like."`,
    `Dunt Seventh-Shell, who works the engine sheds at {planet|the port}, counted our bays out loud, twice, and asked where we'd bought the fittings and whether the plate was original.`,
    `A young Tolm at {planet|the port}, still soft from her moult and keeping to the shade of the pad wall, called across that ours was the finest hull she'd seen. They don't usually come out at all while they're soft.`,
    `"I'll say this once, the way we do," said the Tolm harbourmaster at {planet|the port}. "There's a booth for you at the back wall of any bar in the Holds. Wall behind you, door in front."`,
  ],
};
K['renown.greet.jelly'] = { by: 'word',
  legend: [
    `At {planet|the port} the Oolan had flooded the guest hall for us, which takes them a day. A tailor there said the deep water talks about us now, and then said it again, as if she wanted to be sure she'd heard herself.`,
    `An Oolan teller at {planet|the port}, her light a careful blue, told us the Tide had made up its mind about us. It took the whole hall a season, and she was proud to have been part of it.`,
  ],
  _: [
    `The Oolan broker at {planet|the port} said she'd felt our name coming in on the current for days, and it had reached all of her now, and her light went gold, and she never got round to selling us anything.`,
    `An Oolan harbour clerk at {planet|the port} took an hour over our papers and then didn't charge us. "You can see my light. It isn't a favour, it's the tide, and the tide likes you."`,
    `A young Oolan courier at {planet|the port} drew us a map of the currents she'd ridden to follow our trail, and her helmet went blue and pink while she did it, and she said sorry for staring.`,
    `"We've been talking about you in the flooded hall," the Oolan factor at {planet|the port} said, loud for one of them, "slowly, for a season, and we've come round to liking you." She'd had her helmet polished.`,
    `The Oolan underwriter at {planet|the port} said our premium had come down a tenth because the whole hall felt easier about us, and then asked, a little sharply, that we not spoil it.`,
    `An old Oolan at {planet|the port}, who said he'd begun again twice and remembered the port being built, gave us a bag of dried orchard fruit and couldn't recall our ship's name, and didn't mind that he couldn't.`,
  ],
};

// ---- a raider outclassed by a famous captain calls for backup; we cut the call, or the backup comes
K['renown.human.call'] = [
  `The {name|raider} opened a channel to anyone listening: "That's her, the famous one. There's a bounty on that hull would see me to my pension. Come in and we'll split it."`,
  `The {name|raider} put out a call with a price in it: "Thirty thousand on her, split by however many turn up. Fewer of you, bigger share. Think about it."`,
  `Quietly, on the open channel, from the {name|raider}: "Anyone in range. Big name, small escort. I'll take a fifth for finding her and you split the rest."`,
  `The {name|raider} called for help with her mouth full: "She's worth more than all of us put together, so get here." We could hear her eating through the whole call.`,
  `The {name|raider} broadcast our registry and the bounty on it, plainly, like a notice on a pad wall. Then: "First one here takes the bays. Second takes the hold."`,
];
K['renown.human.cut'] = [
  `The {name|raider}'s call stopped halfway through the share-out.`,
  `The {name|raider}'s signal went to static halfway through "a tenth to whoever gets her drive".`,
  `We cut the {name|raider}'s call before she'd named a price. Whoever was listening heard nothing worth the fuel.`,
  `The {name|raider} was still promising shares when her transmitter went. The last word we heard was "guaranteed".`,
  `Just before the {name|raider}'s call cut out, she was arguing with someone on her own bridge about the split.`,
];
K['renown.human.arrive'] = [
  `{nWord|Two} more ship{s|s} dropped in on the {name|raider}'s call, already arguing about shares on the open channel.`,
  `The {name|raider}'s call brought company. The newcomer's first words were, "Who's paying, and is it in writing?"`,
  `Help came for the {name|raider}: {nWord|two} hull{s|s} that had plainly come a long way and wanted it to be worth the fuel.`,
  `"Here for the famous one," said the first ship in on the {name|raider}'s call. "My cut's a third and I'm not discussing it."`,
  `{nWord|Two} more came in on the {name|raider}'s call. One of them told the rest, quite calmly, that he'd a bet on with a bar on how this ends.`,
];
K['renown.insect.call'] = [
  `The {name|Kessin ship} called it in by the book: "Wing to hive. Listed captain in this system. This vessel's number is insufficient. Request the nearest wing."`,
  `The {name|Kessin ship} began reading our record onto the hive channel, every fight in order, so the hive would know what it was sending ships against, and was still at it when we closed.`,
  `"This is a matter for more than one," the {name|Kessin ship} said, and called her wing. A Kessin alone counts for little and knows it.`,
  `From the {name|Kessin ship}: "Wing. The target is on the roster under famed. Assistance is required. Do not interrupt this transmission."`,
  `The {name|Kessin ship} sent our heading, our speed and our name to the hive, in that order, and asked for ships.`,
];
K['renown.insect.cut'] = [
  `The {name|Kessin ship}'s report to the hive ended at item four of nine.`,
  `We broke the {name|Kessin ship}'s call mid-count. She went on counting for a while, to an empty channel.`,
  `The {name|Kessin ship}'s signal went. She'd have to start her report again from the beginning, which is how they do it, and she hasn't the time.`,
  `"Transmission failed. This vessel is alone," said the {name|Kessin ship} on her short-range set. It didn't sound like a threat.`,
  `Her wing will have the {name|Kessin ship} down as unreported now that her call's gone dark, and they take that badly.`,
];
K['renown.insect.arrive'] = [
  `{nWord|Two} Kessin ship{s|s} came in on the {name|caller}'s call in perfect order and took up their stations without a word about it.`,
  `"Wing reporting as requested," said the first Kessin in. "Positions assigned. Your record has been read to us. We are not yet impressed by it."`,
  `The hive sent {nWord|two}. They arrived on the {name|caller}'s call already in formation, the way they leave port, and closed on us as one.`,
  `Kessin reinforcements arrived for the {name|caller}. The lead ship read out the order, the time it was given and the officer who gave it, and then she fired.`,
  `"Three minutes late against the order," said one of the Kessin arriving on the {name|caller}'s call. "That will be entered, and so will you."`,
];
K['renown.lizard.call'] = [
  `The {name|Mesket ship} called her clutch-cousins slowly, weather first: "Warm out here today. That famous one's on my ground. Come and sit on her with me."`,
  `From the {name|Mesket ship}, unhurried: "Cousins. I'm holding her here. Come when you're warm, but come."`,
  `The {name|Mesket ship} turned her colour up so we'd see it, and called for kin in the same breath. "Not leaving this rock for her or anyone."`,
  `"Famous one on my stern and the heater's working for once," boomed the {name|Mesket ship}. "Somebody come and see this."`,
  `The {name|Mesket ship} sent for help and told her kin to bring blankets. Her cabin heater had been shot out, she said, and she was slowing down.`,
];
K['renown.lizard.cut'] = [
  `The {name|Mesket ship} went very still when her call was cut, and stayed still, holding her ground on her own.`,
  `We cut the {name|Mesket ship}'s call. She didn't try again or say goodbye. She simply held where she was.`,
  `"Cousins? Cousins?" The {name|Mesket ship} kept asking an empty channel, louder each time.`,
  `The {name|Mesket ship}'s call died with her transmitter, and her colour went down, slowly, the way theirs does when they know.`,
  `Her kin won't hear it now. The {name|Mesket ship}'s call is cut, and she's cold and alone out here with us.`,
];
K['renown.lizard.arrive'] = [
  `The {name|caller}'s kin arrived, {nWord|two} of them, and spent a while at the edge of range with their colours up before they came in.`,
  `Help came for the {name|caller}, slowly. They'd warmed their engines first.`,
  `"Here, cousin, here, we're here," the first Mesket in kept saying, talking over the {name|caller} and everyone else.`,
  `{nWord|Two} Mesket ship{s|s} came in on the {name|caller}'s call with the star at their backs, which is how they like a fight.`,
  `"Cold out here. Let's be quick," barked the first of the {name|caller}'s kin to arrive.`,
];
K['renown.raptor.call'] = [
  `The {name|Rhask ship} wasn't calling for rescue. She was calling the pack to the kill: "It's the big name. Come and eat, all of you."`,
  `"Pack. Pack. It's her, the one from the bar stories," the {name|Rhask ship} called. "Come before some other pack gets first share."`,
  `The {name|Rhask ship} sent the pack our heading, flat and quick, and then one word of their own that means come and eat.`,
  `"Hunting the famous one. Need the pack. Bring the young ones to watch," the {name|Rhask ship} called, chewing.`,
  `The {name|Rhask ship} called her pack-mates in and needled them while she did it: last one here gets the scraps.`,
];
K['renown.raptor.cut'] = [
  `We cut the {name|Rhask ship}'s call. She snarled something on short range that wasn't meant for us.`,
  `The {name|Rhask ship}'s call went dead, and she came straight at us anyway, alone.`,
  `We cut the {name|Rhask ship} off from her pack before she'd finished giving them our heading.`,
  `Once, softly, to a dead channel, the {name|Rhask ship} said: "Pack?"`,
  `The {name|Rhask ship} lost her call and kept shouting for her nest-kin anyway, loud enough that we heard it on our own set.`,
];
K['renown.raptor.arrive'] = [
  `The {name|caller}'s pack-mates arrived together, which is the only way Rhask arrive, and fanned out round us without being told.`,
  `{nWord|Two} Rhask came in on the {name|caller}'s call. The first of them asked, quite carefully, whether the famous one had run yet.`,
  `"First share's mine," the first Rhask in shouted. "I was nearest." The {name|caller} told him he wasn't.`,
  `The {name|caller}'s pack arrived, still arguing over who would eat first once we were down.`,
  `They came on the {name|caller}'s call with a youngster among them, flying wide, there to watch the hunt and learn it.`,
];
K['renown.avian.call'] = [
  `The {name|Sirren ship} called the flock in a high quick voice: the biggest hull in the system, a famous one, and the nest fed all winter if they took her.`,
  `"Every perch, to me," the {name|Sirren ship} called. "It's the one they talk about. Think how she'll look moored at the nest."`,
  `The {name|Sirren ship} repeated our registry to her flock twice, exactly, so it would be heard right, and asked for every flight in range.`,
  `From the {name|Sirren ship}, mumbled: "Flight, it's the famous hull. I can't tow her alone. Come and help me take her home."`,
  `"Nest, nest, the big one's here," the {name|Sirren ship} called, too fast, and then said she missed home, and was told to be quiet.`,
];
K['renown.avian.cut'] = [
  `The {name|Sirren ship} had just said the date, as they do before anything that will be remembered, when we cut her call.`,
  `We cut the {name|Sirren ship}'s call. Her flock won't come, but she'll remember us for it.`,
  `"Say again, say it back to me..." The {name|Sirren ship} was asking her flock to repeat the call when it went dead.`,
  `The {name|Sirren ship}'s call never reached the nest.`,
  `Cut the {name|Sirren ship} off mid-call. She said our registry once more, slowly, into the dead channel, so she'd have it.`,
];
K['renown.avian.arrive'] = [
  `The flock came on the {name|caller}'s call, {nWord|two} more, from above and below at once, the way Sirren come at the biggest ship there is.`,
  `Sirren reinforcements took up stations round us by rank, the higher perch above, and waited for the {name|caller} to give the word.`,
  `"We heard, we heard, we heard," said the first of the flock in, repeating the {name|caller}'s call back to her word for word.`,
  `{nWord|Two} Sirren ship{s|s} arrived on the {name|caller}'s call with towing lines already run out.`,
  `The {name|caller}'s flock arrived and took a long look at our paint before they did anything else.`,
];
K['renown.crust.call'] = [
  `The {name|Tolm ship} called every claw in range: "Big shell here, the famous one. There's plate on her for all of us."`,
  `"Outweighed, outgunned, and she's the best hull I've seen in my life," the {name|Tolm ship} called, all in one breath. "Come and help me keep her."`,
  `The {name|Tolm ship} knocked twice on the channel before she spoke, the Tolm way, and asked her yard for help claiming us.`,
  `From the {name|Tolm ship}: "Every boat with a cutter, come. I've measured her twice. She's too big for me alone, and I want her."`,
  `The {name|Tolm ship} called the salvage crews in before the fight was half done, and told them which of our plates were hers.`,
];
K['renown.crust.cut'] = [
  `We cut the {name|Tolm ship}'s call. She'd been reading off which of our plates were spoken for.`,
  `The {name|Tolm ship}'s call was cut. She came at us sideways anyway, on her own, still sizing us up.`,
  `The {name|Tolm ship}'s call went dead, and she went quiet and still, the way a Tolm does when she's measuring whether it's worth it alone.`,
  `"Lost the set. Fine. I'll claim her myself," the {name|Tolm ship} told us, loudly, on short range.`,
  `Cut the {name|Tolm ship}'s call before any other claw heard it.`,
];
K['renown.crust.arrive'] = [
  `{nWord|Two} Tolm salvage boat{s|s} came in on the {name|caller}'s call, cutters out, and stopped at the edge of range to measure us.`,
  `The {name|caller}'s yard arrived and started dividing us up on the open channel: stern plate, bays, the forward frame.`,
  `Tolm came in on the {name|caller}'s call from the side, the way they come, and never from ahead.`,
  `The first Tolm in on the {name|caller}'s call had one question: "Which plate's mine?"`,
  `More Tolm arrived on the {name|caller}'s call. The first knocked twice on our hull with a grapple before she fired.`,
];

// ---- word goes round that she lost a fight; the mood is how the people who saw it feel about her
K['renown.lost.love'] = [
  `Word went round that the {name|raider} beat us. A tug pilot on the next pad said quietly that she didn't believe it, and if it was true, she didn't want to hear it.`,
  `The talk at the next port was that we'd struck to the {name|raider}. An Oolan factor said her light didn't believe a word of it, and showed us: steady blue.`,
  `A Mesket hauler heard about the {name|raider} and started three times to say something. In the end she said it was cold out, and these things happen in the cold.`,
  `"Everyone loses one," a Rhask at the bar said when the news about the {name|raider} came in. "Did you run? No? Then it doesn't count."`,
  `They were saying the {name|raider} had the better of us. A Sirren repeated it word for word, then said she'd heard our side too and would keep both.`,
  `The news about the {name|raider} got ahead of us. The Tolm cook at the next yard put an extra portion on the plate and said she'd lost a claw herself last spring, and look at her now.`,
];
K['renown.lost.respect'] = [
  `By the next port everyone had heard about the {name|raider}. A tug pilot asked us for the whole story and then told it back to us wrong.`,
  `A Kessin clerk had already entered the loss to the {name|raider} on our record. She read it out, and said the record was still, on the whole, a useful one.`,
  `"Beaten by the {name|raider}. It happens. Your price drops a bit till you win one back," said a broker, and knocked a little off our rate there and then.`,
  `The {name|raider}'s crew are telling it in every bar on the lane. A ferry hand told it to us loudly and said "{word|famed}" twice, as if it were a question.`,
  `A Tolm welder had heard about the {name|raider} and wanted to know which plate went first. The stern, we said. He nodded. The stern goes first on anyone, he said, and there's no shame in it.`,
  `A fisherwoman on the pad had heard about the {name|raider} before our lock was open, and teased us about it, hoarse and cheerful, the whole time she was selling us fish.`,
];
K['renown.lost.wary'] = [
  `Word that the {name|raider} had beaten us got round fast. A bank teller at the port remarked, too loud to be private, that perhaps the name had been bigger than the ship.`,
  `"Heard the {name|raider} had you," a Mesket shouted across the pad. "Good. Now you know what a cold morning's like."`,
  `The {name|raider}'s crew were drinking on it at the port. A Sirren pilot told us she'd said for a season that we were overrated, and now she could say it louder.`,
  `A peddler at the port had chalked "beaten by the {name|raider}" under our ship's name on his board, in small neat letters, and was taking bets again.`,
  `A Kessin customs clerk had the loss to the {name|raider} on her desk before we landed. She mentioned it twice during the inspection, and took longer than usual.`,
  `"So the {name|raider} got you. She got me last year, and I never had a name to lose," a brewer at the port said cheerfully, and bought us a drink on the strength of it.`,
];
K['renown.lost.fear'] = [
  `The haven channels were full of the {name|raider} within the hour. One skiff captain kept saying it slowly to anyone who'd listen: she can be beaten, she can be beaten.`,
  `On the Rim they're saying the {name|raider} had us, and every second crew out there is claiming it was them.`,
  `A haven barkeep was telling it as a story: the famous one, the {name|raider}, and a long pause before the end. Pirates who kept clear of us will want to try their luck now.`,
  `Pirate traffic picked up after the {name|raider} beat us. A Rhask pack lead was heard on the haven net asking where we'd gone, and how fast.`,
  `"The {name|raider} put her down. So she can be hurt," said a tired voice on the haven net. "That's all anyone needed to know."`,
  `A Tolm salvager on the pirate net asked for the exact spot where the {name|raider} caught us, and whether any of our plate was left there.`,
];
K['renown.lost.hate'] = [
  `They were glad of the {name|raider} at the port. A nurse at the clinic said she'd stitched up people we'd put there, and wasn't sorry to hear it.`,
  `The postmaster at the port had pinned a notice about the {name|raider} by the door, with our registry underlined. He was laughing before he'd finished telling us why.`,
  `"Struck to the {name|raider}, I hear," said a fisher on the pad. "Shame. We'd all chipped in for a drink for whoever did it, and they've drunk it."`,
  `Someone had painted the {name|raider}'s name on the wall by our berth overnight, very neatly, in the colours of our hull stripe.`,
  `A bank officer at the port said the date before anything else, then told us our credit line was under review "in light of the {name|raider}".`,
  `The Kessin harbour office took the loss to the {name|raider} as cause to inspect our papers again, all of them, in order, slowly.`,
];

// ---- the pirate who beat her is a name now (the sim: nemesisRisen)
K['nemesis.risen'] = [
  `{name|The pirate who beat us} is a name now. A haven bar has a drink named after them already, and it costs more than the others.`,
  `The Rim heard about {name|the pirate who beat us} inside a day. Crews who'd never heard of them before are asking to sign on.`,
  `The bounty on {name|our nemesis} went up the day after they beat us. So did the number of ships flying with them.`,
  `A haven barkeep is doing {name|our nemesis}'s voice for the regulars, telling how they beat us. We're told it's a good likeness.`,
  `A bounty hunter at the port had already changed her sheet: {name|our nemesis}, beat a famous captain, price doubled. She found the sum funny.`,
  `{name|Our nemesis} has a story to tell now, and it's about us. Every crew on the Rim will want to hear it, and some will want to try it for themselves.`,
];

// ---- that pirate, met again: a hail (sim.js nemesisRisenSpawn), with the nemesis as the speaker
K['nemesis.taunt.famous'] = [
  `"I've been dining out on you for weeks. Come and give me something new to tell."`,
  `"They know my name because of you. I came to say thank you, properly."`,
  `"Last time cost you your name. This time I'll have the ship as well."`,
  `"Back in {system|my space}, in the {ship|same hull}. I hoped you would be."`,
];
who('nemesis.taunt.famous', { who: ['nem_creditor', 'nem_kin'], crowd: 'pir.captain', named: 0.6, anyGov: true });
say('nem_creditor', 'nemesis.taunt.famous', [
  `"{ship|Your hull}. There's a new column in my book for you: what you're worth to me now. It's a large figure."`,
  `"Nine days by a beacon for you, {ship|your hull}. They stopped laughing at me after last time. Don't quote me."`,
  `"I left a drink on the counter to come here. I've done that before, over you. This time I'll finish it."`,
]);
say('nem_kin', 'nemesis.taunt.famous', [
  `"Well now. Eating, sorry. They sing about me at the nest since I beat you. My sister would've laughed at that."`,
  `"No fire, master, same as before. I'll knock the drive out and we'll talk about what I'm owed."`,
  `"I'd sooner be at the lake. But the pack wants the famous one again, and I owe them."`,
]);
spl('nemesis.taunt.famous', 'human', [
  `"Beating you doubled my price. Beating you twice, I retire. Hold still."`,
  `"Your bounty's mine twice now, the old one and the new one. Long story. It ends in {system|this system}."`,
  `"Quietly, now. One more of you and I buy a farm with a well. Don't make me wait for it."`,
]);
spl('nemesis.taunt.famous', 'insect', [
  `"Our record of the last meeting is complete. This meeting is opened. You may state your intentions."`,
  `"The hive lists you as beaten, by us. We've come to make the entry final."`,
  `"Entry: the {ship|hull}, sighted in {system|this system}. Second entry to follow. We've waited some time for it."`,
]);
spl('nemesis.taunt.famous', 'lizard', [
  `"I've been warm on that win for a month. Now you're standing in my sun again."`,
  `"Cold here. I'll be quick. You know how this went last time."`,
  `"Warm star behind me, you squinting into it. Same as last time. Same as last time."`,
]);
spl('nemesis.taunt.famous', 'raptor', [
  `"The pack's eaten first at every table since we beat you. Come and let us keep it that way."`,
  `"We hunted the famous one and brought her down. Run this time. We'd like that."`,
  `"Hold your course, then. It didn't help you last time."`,
]);
spl('nemesis.taunt.famous', 'avian', [
  `"I said I'd remember your registry. I have. Every perch in my flock knows it now."`,
  `"The date's noted, and the place, {system|here}. The nest still talks about last time."`,
  `"Your paint's no better. The tow lines are ready this time. I'd hate to waste them."`,
]);
spl('nemesis.taunt.famous', 'crust', [
  `"My moult's due and I've waited for this one. Your hull's the shell I mean to grow into."`,
  `"Two knocks. That was the first."`,
  `"Last time I took a plate. This time I'm taking the frame. I'll say it once."`,
]);
spl('nemesis.taunt.famous', 'jelly', [
  `"It reached all of me, last time, and I've been drifting toward you ever since."`,
  `"I'm sorry about last time, and you can see my light, and I'm going to do it again."`,
  `"The current's brought you back to me. Please don't come closer, I'm startled already."`,
]);

// ---- what each people does about her name (fx renownAct), for when the sim logs them
// flee: pirates who fear her break off (the Rhask never do)
K['renown.human.flee.fear'] = [
  `The {name|raider} saw who we were and turned for the jump point. "Not at that price. Not at any price," her pilot said, out of breath.`,
  `"I know that registry. There's no money in it," the {name|raider} said loudly, and left.`,
  `The {name|raider} worked out what fighting us would cost and broke off without a word.`,
  `The {name|raider}'s captain was ordering her about before her crew had finished reading our name off the scope.`,
];
K['renown.insect.flee.fear'] = [
  `The {name|Kessin ship} found us on her roster under a word she didn't like, and withdrew, by the book, at the regulation speed.`,
  `"Target exceeds this vessel's instructions," the {name|Kessin ship} reported to someone, and turned away.`,
  `The {name|Kessin ship} read our record into her log, entry by entry, while she backed off to the edge of range and then out of it.`,
  `The {name|Kessin ship} held still for a full minute, deciding, and then left. One Kessin ship alone won't take a fight its hive hasn't ordered.`,
];
K['renown.lizard.flee.fear'] = [
  `The {name|Mesket ship} dumped her hold the moment she read our name, and ran. They don't come back for what they drop.`,
  `"No," said the {name|Mesket ship}, after a long pause. "Not you. Not in this cold." She turned for the star.`,
  `The {name|Mesket ship} let her cargo go and burned away. "Have it. I'd sooner lose the freight than the boat."`,
  `The {name|Mesket ship} put her colour up at the edge of range, saw who we were, let it fade, and went.`,
];
K['renown.avian.flee.fear'] = [
  `"Not that one. Not even for the nest," barked the {name|Sirren ship}, and the flight broke away.`,
  `The {name|Sirren ship} said our registry over to herself, once, the way they do with a thing to remember, and turned south.`,
  `The {name|Sirren ship} looked us over, decided we weren't for towing, and left without wasting a word on it.`,
  `"Lovely paint. No, thank you," said the {name|Sirren ship}, and climbed away.`,
];
K['renown.crust.flee.fear'] = [
  `The {name|Tolm ship} measured us at the edge of range and found she was the smaller, and a Tolm doesn't argue with a measurement, so she went.`,
  `"Too big. Too famous. Too much plate," the {name|Tolm ship} said, counting it off, and backed away sideways.`,
  `The {name|Tolm ship} came in sideways, read our name, and kept going sideways until she was gone.`,
  `"I'm not growing into that one this year," said the {name|Tolm ship}, and broke off.`,
];
K['renown.jelly.flee.fear'] = [
  `The {name|Oolan ship} let the current take her away from us. "It's reached all of me," she said, "and all of me says no."`,
  `The {name|Oolan ship}'s light went pale and she drifted off our heading, slowly, as if she'd meant to all along.`,
  `"We'll drift on, I think, and you'll go on, and that'll be best," said the {name|Oolan ship}, and did.`,
  `The {name|Oolan ship} said she was sorry, though she hadn't done anything yet, and turned away with her charge still in the coils.`,
];
// seek: a Tolm crew marks a famous hull as its shell; a Rhask pack comes hunting her for the glory
K['renown.crust.seek.fear'] = [
  `The {name|Tolm ship} turned toward us, plainly frightened. "My moult's on me. It's a shell like yours or none at all."`,
  `"I'm scared of you and I'll be soft in a week," the {name|Tolm ship} said quickly. "Better you than some small one." And in she came.`,
  `The {name|Tolm ship} knocked twice on the channel and said nothing else. Then she came for us, shaking all over.`,
  `"My young ones drew your ship on the galley wall," the {name|Tolm ship} said. "I promised them I'd live in her. Forgive me."`,
];
K['renown.crust.seek.wary'] = [
  `The {name|Tolm ship} came at us sideways, measuring as she came. "That's the one I'll moult into. I've been looking a long time."`,
  `"Claim," the {name|Tolm ship} called, just the one word, too loud, and turned in on our stern plate.`,
  `The {name|Tolm ship} had chalked our registry on her own hull, the way they mark a shell they mean to have, and came looking for us.`,
  `"Whoever lives in your hull gets talked about," the {name|Tolm ship} said as she closed. "I'd like to be talked about."`,
];
K['renown.crust.seek.respect'] = [
  `"My time's come," the {name|Tolm ship} said slowly. "I'd like to make a home of your hull. It'd be the finest shell in the Holds."`,
  `The {name|Tolm ship} told us, flatly and very loud, that she'd turn our hull into the best home a Tolm ever had, and keep the paint.`,
  `"I'll keep her well. I'll knock twice every time I go in," the {name|Tolm ship} promised us, coming about.`,
  `The {name|Tolm ship} told her crew on an open channel that the famous one's hull would be their home by morning, and to mind the plating.`,
];
K['renown.crust.seek.love'] = [
  `The {name|Tolm ship} said she loved our ship, all of her, which was why she had to have her, and asked us to understand.`,
  `"It's an honour, what I'm about to do," the {name|Tolm ship} called. "I'll live in the best hull in the lanes and say your name every day."`,
  `"My time has come," said the {name|Tolm ship}. "I'll make the most glorious home in the Holds out of your hull. They'll queue to see it."`,
  `The {name|Tolm ship} knocked twice on our hull with a grapple, gently, like a guest, and then started cutting.`,
];
K['renown.raptor.seek.fear'] = [
  `A Rhask pack came looking for us. The lead's voice wasn't steady, but she said it anyway: "Whoever brings down the famous one eats first for life."`,
  `"Frightened? Course we are. The hunt's still on," said the lead on the {name|Rhask ship}, and the pack spread out round us.`,
  `The {name|Rhask ship}'s pack had come a long way to find us and admitted it was afraid. They came in anyway, together, close enough to collide.`,
  `"I'll be the one they sing about," the youngest of the {name|Rhask ship}'s pack said quietly, more to himself than to us.`,
];
K['renown.raptor.seek.wary'] = [
  `A Rhask pack dropped in on our heading, hunting us by name. Their lead said there'd be a ship named after her by spring.`,
  `"There she is," the lead on the {name|Rhask ship} said, flat and too loud. "Everyone see her? Good. None of us runs, and we hope she doesn't."`,
  `The {name|Rhask ship}'s pack had come hunting the name, not the cargo. The lead said the bounty was a bonus.`,
  `A Rhask pack found us, every crest up, and the lead called out that they'd tested our flanks in the bar stories and knew where to go.`,
];
K['renown.raptor.seek.respect'] = [
  `The {name|Rhask ship}'s pack came for us and said so plainly: "You don't run. That's why we want you. Hold, and we'll see who eats."`,
  `"Hunting you is an honour," the lead on the {name|Rhask ship} said, precisely. "Losing to you would be one too. We'd prefer the first."`,
  `The {name|Rhask ship}'s pack had brought their young to watch. The lead apologised for it, and said there was no better hunt in the lanes to learn from.`,
  `"We want the story more than the bounty," the {name|Rhask ship} called. "We'll take the bounty too, if it's going."`,
];
K['renown.raptor.seek.love'] = [
  `A Rhask pack out of the Ranges came to hunt us, and they love us there. The lead said a hunt was the best thing they had to give, and they were giving it.`,
  `"Nest-kin say you're the best hunt in the lanes," the lead on the {name|Rhask ship} said, very quietly. "We came to see. No hard feelings, whoever eats."`,
  `The {name|Rhask ship}'s pack came in chattering, all at once, about how they'd tell it at the nest once they'd hunted the famous one.`,
  `"Don't run. We'd hate it if you ran," the lead on the {name|Rhask ship} called. "We'd chase you anyway."`,
];
// the peoples who love her, in their own way
K['renown.crust.salvage.love'] = [
  `A Tolm salvage crew was on our kill before it stopped spinning, and sent our share across unasked. Their boss grumbled that it was more than she'd pay anyone else.`,
  `The Tolm stripped our kill to the frame in minutes and paid us a tenth of the plate. "Your kill, your tithe," their tally-keeper said, and drummed a claw on the console.`,
  `"We'll strip it and you'll get a share. It's how we treat a captain we like," the Tolm on the salvage boat said, gloomily.`,
  `A Tolm salvager knocked twice on the wreck we'd made, then on our hull, and sent over our share of the plate. "That's the little ones' school fees," she said, and started to tell us what ours was for, and lost the thread.`,
];
K['renown.avian.fuel.love'] = [
  `A Sirren courier came alongside and filled our tanks. He refused payment, loudly, twice, and said he'd remember being offered it.`,
  `"Tanks low. Can't have that," the Sirren tender said, and ran her line across before we'd answered.`,
  `A Sirren tug passed us fuel and a remark about our paint, in that order. She wouldn't take the credits.`,
  `A Sirren courier topped up our tanks in her flock's name, and said our registry back to us as she went, so we'd know it was kept.`,
];
K['renown.jelly.sting.love'] = [
  `An Oolan ship drifted across the {name|pursuer}'s path and discharged, and the {name|pursuer}'s engines went dark. "Sorry," the Oolan said to it, and meant it, and drifted on.`,
  `The Oolan who'd been drifting near us lit up and stung the {name|pursuer} dead in space. "That was for you," she told us, "and I'm sorry for them, and it's done."`,
  `"Go on, we'll keep them," an Oolan pilot said, unhurried, and her ship's charge took the {name|pursuer}'s drive out for a while.`,
  `An Oolan liner, of all things, discharged into the {name|pursuer} as it passed us, and apologised to it on the open channel for as long as we were in range.`,
];
K['renown.lizard.warn.love'] = [
  `A Mesket on the Colonial net told us where her cousin was lying cold behind the moon, waiting for traffic. "He's family. You're you. Go round him."`,
  `"There's one of ours sitting dark off your heading. Four days now. He'll be stiff, but he'll fire," a Mesket hauler told us, quickly, and closed the channel.`,
  `A Mesket militia pilot marked a cold ship on our chart, one of their own kin gone bad, lying still where the star doesn't reach.`,
  `"I'm telling you because you hold your rock," a Mesket said on the open channel, "and he doesn't. He's in the cold off your bow."`,
];
// scatter: where she is hated, the traders of that system's people clear out when she arrives
K['renown.human.scatter.hate'] = [
  `The haulers in {system|the system} saw our registry and turned for the jump point, all of them, without a word on the channel.`,
  `"Not worth the risk at any rate," a hauler said on the open channel, and the rest of the traffic took the hint and cleared off.`,
  `A freighter captain in {system|the system} broadcast our registry to the other traders, slowly and clearly, and gave them a heading out.`,
];
K['renown.insect.scatter.hate'] = [
  `The Kessin traders in {system|the system} formed up and withdrew together, in good order, as soon as we were listed on their boards.`,
  `"This vessel is advised to avoid you," a Kessin freighter told us, without any heat in it, and the rest of her wing followed her out.`,
  `The Kessin merchants in {system|the system} logged our arrival, logged their departure, and left in the order they'd been listed.`,
];
K['renown.lizard.scatter.hate'] = [
  `The Mesket haulers in {system|the system} dropped whatever they couldn't carry fast and ran from us. There's freight drifting all down the lane.`,
  `"It's her. Dump it, all of it, go," a Mesket trader shouted to her convoy, and they went.`,
  `The Mesket traders in {system|the system} flushed dark at the sight of us and turned for the star, slowly at first, then not slowly.`,
];
K['renown.raptor.scatter.hate'] = [
  `The Rhask merchants in {system|the system} pulled their ships into one group and left as a pack, the slow ones in the middle.`,
  `"Stay together. Don't run, just leave," the Rhask convoy lead told her ships, quietly, and they went off our heading at an even pace.`,
  `A Rhask freighter in {system|the system} told us, out of breath, that her pack didn't trade with us and wasn't going to, and her whole convoy turned away.`,
];
K['renown.avian.scatter.hate'] = [
  `The Sirren traders in {system|the system} said our registry aloud to each other as a warning, and scattered, every flight its own way.`,
  `The Sirren merchants in {system|the system} remembered us from something. All of them left at once.`,
  `A Sirren courier in {system|the system} told us, quite politely, that the flock would rather not be seen near us, and the whole flock went.`,
];
K['renown.crust.scatter.hate'] = [
  `The Tolm boats in {system|the system} measured us, didn't like the measurement, and backed off sideways out of the lane.`,
  `"That hull's been used against the Holds. We don't sit near it," a Tolm trader told us, and her convoy went.`,
  `The Tolm salvagers in {system|the system} put their backs to the nearest rock and waited for us to pass. Not one of them would trade.`,
];
K['renown.jelly.scatter.hate'] = [
  `The Oolan traders in {system|the system} let the current take them away from us, unhurried, as if they'd been leaving anyway.`,
  `"You can see my light, and it's red, and we're going," an Oolan freighter said, and her convoy drifted off our heading.`,
  `The Oolan merchants in {system|the system} pulled away from us slowly, their charges up, so we'd know not to follow.`,
];
// yield: a crew beaten half to pieces strikes to a feared captain unasked (its hail is hail.surrender; this is the log's line)
K['renown.human.yield.fear'] = [
  `The {name|raider} struck before we'd asked her to. Her captain said, very precisely, that she'd heard what happens to crews who make us ask.`,
  `The {name|raider} put her colours down unasked. "I'd like to go home and tell my mother I met you and lived," her pilot said softly.`,
  `The {name|raider}'s captain surrendered without being asked, complaining the whole time that the job hadn't paid enough to be shot at by somebody famous.`,
  `The {name|raider} struck on her own. "I know when a fight's over, and with you I'd rather know it early," her captain said.`,
];
K['renown.insect.yield.fear'] = [
  `The {name|Kessin ship} struck unasked and gave her reasons in one breath: our record, the odds, and her order to bring the wing home.`,
  `"This vessel is surrendering ahead of the request," said the {name|Kessin ship}. "It saves time, and you would have made it."`,
  `The {name|Kessin ship} yielded before we'd called for it, and entered the surrender in her own log while we listened.`,
  `The {name|Kessin ship} began reading us her manifest before we'd asked for anything. She'd decided to strike, and she wanted it done in order.`,
];
K['renown.lizard.yield.fear'] = [
  `The {name|Mesket ship} let her colour fade and struck unasked. "Take the cargo. We'd have dropped it to run anyway, and you'd have caught us."`,
  `"We're done, we're done," boomed the {name|Mesket ship}, eating through it. "No shame in it. Not with you."`,
  `The {name|Mesket ship} struck without being asked and kept her colour down, which a Mesket can't fake.`,
  `"Cold out here, and you're who you are," the {name|Mesket ship} said, very quietly, and struck.`,
];
K['renown.avian.yield.fear'] = [
  `The {name|Sirren ship} struck before we'd asked, and said so loudly, so her flock would hear it was her own choice.`,
  `"I've heard what you did at the last nest," the {name|Sirren ship} said softly, "word for word," and struck her colours without being asked.`,
  `The {name|Sirren ship} struck unasked. Her captain asked only that we not mark her paint any more than we had.`,
  `"I'll not be towed by anyone, but I'll strike to you," the {name|Sirren ship} said, and did, before we'd asked.`,
];
K['renown.crust.yield.fear'] = [
  `The {name|Tolm ship} measured us once more and struck unasked. "You're the bigger shell. I knew it before I came in," she whispered.`,
  `The {name|Tolm ship} knocked twice on the channel and struck without being asked, the way a Tolm ends a quarrel she's lost at the measuring.`,
  `"Struck. Take the bays and leave me the frame," the {name|Tolm ship} said, flatly, before we'd asked for anything.`,
  `The {name|Tolm ship} gave up unasked, and asked in return to watch our hull go past close up.`,
];
K['renown.jelly.yield.fear'] = [
  `"It's reached all of me that you'd win," the {name|Oolan ship} said, yielding before we'd asked, "and I'd sooner it stopped here."`,
  `The {name|Oolan ship} struck unasked and apologised at length for having fired at all, and asked us to send word to her family that she'd met us.`,
  `"We'll stop now, I think," the {name|Oolan ship} said, loud for an Oolan, and let her coils go dark.`,
  `The {name|Oolan ship}'s light went pale and she yielded, slowly, without being asked.`,
];
// cold: a Mesket crew lies cold on the lane of a captain the outlaws fear, set for her (a hint, not a sighting)
K['renown.lizard.cold.fear'] = [
  `A Mesket voice on a cold channel ahead, hoarse and too pleased with itself: "Engines off. Let her come to us. We've all day."`,
  `Something on the scope ahead, cold and not moving: {nWord|one} contact{s|}, engines off. Mesket lie like that for days.`,
  `We caught a Mesket crew chattering on short range before they went quiet. They'd heard which lane we run, and they'd be waiting where the star doesn't reach.`,
  `"Cold boats on her lane, heaters off, and none of you moves till she's in range," someone said on a Mesket channel, quickly, and then nothing more.`,
  `"My cousins have gone out to lie cold on your lane," a Mesket hauler boomed as she passed us. "They're frightened of you. That's what we do when we're frightened."`,
];
// shadow: a patrol of a nation that hates her comes in behind her and follows her through its space
K['renown.human.shadow.hate'] = [
  `A patrol, the {name|cutter}, came in behind us and stayed there. Her captain said quietly that she wasn't stopping us, only writing down where we went.`,
  `"Just keeping you company," the {name|patrol} said, too cheerfully, and settled in on our stern.`,
  `The {name|patrol} took up station off our quarter and asked, politely, where we were headed. We didn't say, and she followed anyway.`,
  `"You're on overtime, I'm on overtime, so let's both keep moving," the {name|patrol} barked from our stern, and kept pace with us across {system|the system}.`,
];
K['renown.insect.shadow.hate'] = [
  `A Kessin patrol, the {name|patrol}, fell in behind us at a set distance and reported our heading to the hive every minute on an open channel, so we'd hear.`,
  `"You are on a list, and lists are followed," the {name|patrol} said after a long pause, and fell in behind us.`,
  `The {name|patrol} picked up our trail at the jump point and has kept to it since, the way a Kessin clerk follows a matter from one form to the next.`,
  `A Kessin patrol has us under an escort we didn't ask for. It sits twelve ship-lengths back, exactly, and hasn't varied.`,
];
K['renown.lizard.shadow.hate'] = [
  `A Mesket patrol came off its rock to sit on our stern. On the open channel, hoarse: "Go on. I'm warm today. I can follow you all day."`,
  `The {name|patrol} took up station behind us and said nothing at all, for a very long time, with her colour up the whole way.`,
  `A Mesket patrol is shadowing us, slowly, and making a show of it: guns out where we can see them, colour up, never closing.`,
  `"This is our ground, and you're not welcome on it," the {name|patrol} said, carefully. "I'll see you off it."`,
];
K['renown.raptor.shadow.hate'] = [
  `A Rhask patrol fell in behind us. "Run, if you like. We'd enjoy it," their lead said, slowly and loudly.`,
  `The {name|patrol} and her pack-mates have been testing our flanks since the jump point, one side and then the other, not firing.`,
  `A Rhask patrol is following us at the pace we fly and no faster. They're waiting to see if we bolt.`,
  `"We know the ship. We know what it did. Keep your course and we'll keep ours, behind you," the {name|patrol} called.`,
];
K['renown.avian.shadow.hate'] = [
  `A Sirren patrol came up behind us and repeated our registry to its flight, slowly, every letter, and then kept station on our stern.`,
  `The {name|patrol} has been on our stern since the jump point. Her captain said, softly, that the aerie hasn't forgotten us and isn't going to.`,
  `A Sirren patrol is shadowing us in strict order of rank, the higher perch nearest, counting our jumps aloud on the open channel.`,
  `"Your paint's still bad," the {name|patrol} said, coming in behind us. "We'll be here to see it the whole way."`,
];
K['renown.crust.shadow.hate'] = [
  `A Tolm patrol came in behind us sideways and stayed there, never quite ahead or behind, measuring us the whole way.`,
  `The {name|patrol} chalked our registry on her own hull, where we could see it, and followed.`,
  `"Holds patrol. That's a hull we don't like in our water. We'll walk you out," the {name|patrol} said quickly, and fell in behind.`,
  `A Tolm patrol is shadowing us with her cutters out, which is a Tolm saying that if there's a wreck, it'll be hers.`,
];
K['renown.jelly.shadow.hate'] = [
  `An Oolan patrol has drifted in behind us and is keeping pace, its light a dull red the whole way, near enough that we'd feel its charge.`,
  `"We'll follow you, and there's no hurry, and we'll be here when you stop," the {name|patrol} said, very low.`,
  `The {name|patrol} is drifting after us across {system|the system}, unhurried and charged up, and wants us to know it.`,
  `An Oolan patrol fell in behind us and asked where we were going, and when we didn't answer, said it would find out with us.`,
];
// volunteer: in a bar where she is loved, a captain of that people offers to fly with her for a day's pay (a hire offer's line)
K['renown.human.volunteer.love'] = [
  `"One day's pay up front and I'll fly with you. I'd like to be able to say I did, and then be left alone to say it."`,
  `"I'd charge anyone else the signing fee. You, I'll take {amount|the going rate} a day and the story."`,
  `"Ships near yours get shot at, I know. That's worth {amount|the going rate} a day to me."`,
  `"Waive the fee? For you I'd waive lunch. {amount|The going rate} a day and I'm yours, love."`,
];
K['renown.insect.volunteer.love'] = [
  `"This pilot requests a place on your roster. The fee is waived. Being of use to you is the fee."`,
  `"I'd like to be listed with your fleet. Please don't thank me. Only enter me properly."`,
  `"I've read your record twice. I'll fly for {amount|the going rate} a day. The hive will ask me why, and I'll tell them."`,
  `"Put me on your roster. Twelve of my brood asked for this place and I won it."`,
];
K['renown.lizard.volunteer.love'] = [
  `"I'll fly with you for {amount|the going rate} a day. Keep the cabin warm and I'll hold any rock you like."`,
  `"No signing fee. You hold your rock. I'd like to hold it beside you, for a while."`,
  `"I don't move for most people. I'll move for you. Not before noon, mind."`,
  `"My clutch said go, so I've come. {amount|The going rate} a day and a place near your heater."`,
];
K['renown.raptor.volunteer.love'] = [
  `"Hunt with you? No fee. Pack-mates don't charge each other."`,
  `"You don't run. I've wanted to fly with someone who doesn't run. {amount|The going rate} a day, and I eat after you."`,
  `"I'm not much of a pack on my own. With you I would be. Take me on."`,
  `"My nest-kin said fly with that one or don't come home. So. {amount|The going rate} a day."`,
];
K['renown.avian.volunteer.love'] = [
  `"I'd fly a lower perch than yours for nothing. {amount|The going rate} a day will do, and I'll say nothing about your paint."`,
  `"I'll fly with you and remember every word of it. {amount|The going rate} a day, no signing fee."`,
  `"My chicks will ask who I flew with. I'd like the answer to be you."`,
  `"The aerie talks about you. I'd like to be in the part they tell. Waive the fee."`,
];
K['renown.crust.volunteer.love'] = [
  `"I'll fly with you for {amount|the going rate} a day. Close to that hull. Close is enough for me."`,
  `"No signing fee. I'd like to fly near the finest shell in the lanes and say I knew her."`,
  `"Put me on your stern. I'll keep my plate between you and them. Said once."`,
  `"All I'm asking is the berth behind you. {amount|The going rate} a day, and I'll knock twice before I ask for more."`,
];
K['renown.jelly.volunteer.love'] = [
  `"It's reached all of me that I'd like to fly with you. That took a season. {amount|The going rate} a day will do."`,
  `"You can see my light. I'm not asking a fee. I'll drift wherever you're going."`,
  `"I'll come along, and I'll keep my charge for whoever follows you, and I'll be sorry to them, not to you."`,
  `"There's no hurry about the fee, because there isn't one. Only don't leave without me, I'm slow to the pad."`,
];
// A renown kind named for a people is that people's own: nobody else says it (KIND_SPECIES).
for (const k of Object.keys(K)) { const m = /^renown\.(?:greet\.)?(human|insect|jelly|lizard|raptor|avian|crust)(?:\.|$)/.exec(k); if (m) KIND_SPECIES[k] = m[1]; }

// ======================================================================================== fleets and titans
// docs/FLEETS.md §4 (sim.js "round twelve: nation fleets and titans"). Log lines, the reporter's past tense, every speaker
// rolled first (.ev-idle-work/lore/r5/rolls3.txt). A titan speaks seldom, and the Bloom not at all: mostly it is the people
// round it who react. `foe` (a fleet action's home nation) and `by` (who brought a titan down) are gov keys; derive() gives
// them words: {foeNation} / {byNation} the adjective ("the Rhask line"), {foeName} / {byName} the noun ("to the Ranges").
// ---- a nation's capital on station, dread, felled; a fleet action at the border
K['fleet.fed.capital.hail'] = [
  `The {name|Federation Bastion} is on station in {system|the system}, her line around her. Her signals officer read our registry back to us, slowly and loudly, and asked us to keep our guns cold while we're near.`,
  `"Bastion to the {ship|freighter}. You're inside our picket. Hold your heading, keep your speed down and have your papers ready, we're short-staffed," said a breathless lieutenant.`,
  `The {name|Federation Bastion} sits over {system|the system} like a city with engines. Her picket waved us through, and someone aboard sang the clearance instead of reading it.`,
  `A Federation officer on the {name|Bastion} told us, in no hurry, that the line could see us safe to the jump point for a modest escort fee, receipt provided.`,
];
K['fleet.fed.capital.dread'] = [
  `The {name|Federation Bastion} has us on her plot. Her whole line turned with her, every gun at once, the way the Federation fires.`,
  `"{hull|Bastion} to the vessel on our plot: you are named in a warrant and inside our range," a pleasant voice told us. "Both can be put right by stopping."`,
  `There's a Federation Bastion in {system|the system} and she's turning toward us. Brisk counted her turrets and then stopped counting.`,
];
K['fleet.fed.capital.felled'] = [
  `The {name|Federation Bastion} came apart in sections, the way a city burns, block by block. Her enemies paid {amount|the bounty} before the fires were out.`,
  `The {name|Federation Bastion} is down, and the Federation will have our registry pinned up in every office on the lane by morning.`,
  `The {name|Federation Bastion} is wreckage, and her line is scattering. Somewhere a clerk is already writing to her crew's families.`,
];
K['fleet.fed.battle'] = [
  `A Federation battle line jumped into {system|the system} in close order, cutters out front, and the {foeNation|home} line came up to meet it. Both sides are reading warrants at each other.`,
  `The Federation have brought a line into {system|the system}, polished and in step. The {foeNation|local} ships are forming up, and the traffic is getting out of the way.`,
  `"All civilian traffic, clear the lane, this is a Federation action," came on every channel at once, and then the {foeNation|defending} line opened fire.`,
];
K['fleet.reb.capital.hail'] = [
  `The {name|Colonial Sunwarden} is sitting on the warm side of {system|the system} with her line basking around her. Her captain told us to come and warm ourselves by her if we liked, and not to touch anything.`,
  `"Warm day," said the {name|Colonial Sunwarden}, and that was the whole of the greeting. She's held the same spot by the star since morning.`,
  `The {name|Colonial Sunwarden} put her colour up for us, which on a hull that size is a whole flank going gold. A friendly colour, her comm said.`,
  `"You're welcome in {system|the system}," the {name|Colonial Sunwarden} said after a long pause, "for as long as it stays warm."`,
];
K['fleet.reb.capital.dread'] = [
  `The {name|Colonial Sunwarden} has gone cold and still on our heading. Mesket ships do that just before they fire.`,
  `"Our rock," the {name|Colonial Sunwarden} said, very quietly, and her whole line lit their heaters at once.`,
  `A Colonial Sunwarden is holding the warm side of {system|the system} against us, and she isn't going to be drawn off it.`,
];
K['fleet.reb.capital.felled'] = [
  `The {name|Colonial Sunwarden} broke up slowly, still holding her position as she went. Her enemies paid {amount|the bounty} for it.`,
  `With the {name|Colonial Sunwarden} gone, her line dropped everything they couldn't carry and ran for the star.`,
  `The {name|Colonial Sunwarden} is gone. A clutch-family held her for three generations, and the farms will know by tonight.`,
];
K['fleet.reb.battle'] = [
  `A Colonial line slid into {system|the system} with its heaters off, and came up cold on the {foeNation|home} ships before they'd seen it.`,
  `Colonial ships have come into {system|the system} and stopped at the edge of range with their colours up, the whole line, to let the {foeNation|other} side look at them first.`,
  `The Colonies have jumped a battle line into {system|the system}, and the {foeNation|home} line is forming to meet it on the warm side of the star.`,
];
K['fleet.aur.capital.hail'] = [
  `The {name|Aurelian Matriarch} is on station, her line ranked above and below her by perch. Her herald said our registry back to us in full, which is a courtesy.`,
  `"We remember the {ship|freighter}," the {name|Aurelian Matriarch} said, and let us pass under her without another word.`,
  `The {name|Aurelian Matriarch} sent a compliment on our paint across the whole of {system|the system}, on an open channel, loud enough for every ship in the lane.`,
  `The {name|Aurelian Matriarch} holds the high perch over {system|the system} today. Her steward asked, softly, whether we'd seen her sister ship, and wished us a good season.`,
];
K['fleet.aur.capital.dread'] = [
  `The {name|Aurelian Matriarch} has us. Her lancers are spreading round us from every side at once, and her towing lines are already out.`,
  `"Your registry is remembered," the {name|Aurelian Matriarch} said, and turned her whole line toward us.`,
  `The {name|Aurelian Matriarch} is coming down on us from above, the way the flock comes, and she's bigger than anything we've fought.`,
];
K['fleet.aur.capital.felled'] = [
  `The {name|Aurelian Matriarch} came down. The rest of her flight broke and scattered, every perch for its own nest, and the Empire's enemies paid {amount|the bounty}.`,
  `The {name|Aurelian Matriarch} is dead by our guns. The Sirren will say our registry to their chicks for a generation, and not kindly.`,
  `The {name|Aurelian Matriarch} is wreckage, the bounty is paid, and the aerie will have heard before we're out of the system.`,
];
K['fleet.aur.battle'] = [
  `An Aurelian line came into {system|the system} from above, ranked by perch, and dropped on the {foeNation|home} ships all at once.`,
  `The Empire has brought its line into {system|the system}, and its herald is reading out the grievance in full before the first shot.`,
  `Aurelian ships in {system|the system}, freshly painted, in strict order. They're going for the biggest {foeNation|enemy} hull first.`,
];
K['fleet.kes.capital.hail'] = [
  `The {name|Kessin Queenguard} is on station in {system|the system}, her drones out in a ring of twelve. She stated her office, her wing and her business, and wished us a useful day.`,
  `"Vessel noted. Vessel cleared. Vessel may proceed," said the {name|Kessin Queenguard}, and her ring of drones opened to let us through.`,
  `A Kessin Queenguard sits over {system|the system}, and every Kessin ship in the lane has formed on her. From here it looks like one ship.`,
  `The {name|Kessin Queenguard}'s duty officer read us the standing orders for {system|the system}, all thirty-six of them, and then said we were welcome.`,
];
K['fleet.kes.capital.dread'] = [
  `The {name|Kessin Queenguard} has entered us on her roster as a target. Her drones are coming out four at a time, in order.`,
  `"The hive has a matter with you," barked the {name|Kessin Queenguard}. "The matter is now."`,
  `A Kessin Queenguard is boxing us in, wing by wing, without any hurry. There's no lane out of here that they haven't counted.`,
];
K['fleet.kes.capital.felled'] = [
  `The {name|Kessin Queenguard} is down. Her drones went still in the same moment, every one, and drifted.`,
  `We brought down a Kessin Queenguard. Her wing reformed on the nearest ship and left in good order, logging the loss as they went, and we've been paid {amount|the bounty} for it.`,
  `The {name|Kessin Queenguard} has been struck from the Concord's roster, and our registry entered in her place, under a heading they keep for very few.`,
];
K['fleet.kes.battle'] = [
  `A Kessin wing of thirty-six came into {system|the system} in perfect order and began boxing in the {foeNation|home} line, ship by ship.`,
  `The Concord has jumped a line into {system|the system}. Its order of battle went out on an open channel first, so the {foeNation|other} side would know what was coming.`,
  `Kessin ships are filling {system|the system} in formation, their drones with them, and the {foeNation|home} line is trying to break it up.`,
];
K['fleet.ool.capital.hail'] = [
  `The {name|Oolan Siphon} is drifting through {system|the system}, slow as a tide, her lights a calm green. Her comm said we were welcome, and that she'd keep her field in.`,
  `"We're passing, and you're passing, and the current's wide enough for both," said the {name|Oolan Siphon}, and her light went a little gold.`,
  `An Oolan Siphon is on station here, the size of a reef, trailing her drifters behind her. Her light flickered at us, which they say means hello.`,
  `The {name|Oolan Siphon}'s helmsman asked us, kindly, to keep well off her flank, since she startles easily and she'd hate to.`,
];
K['fleet.ool.capital.dread'] = [
  `The {name|Oolan Siphon} has turned toward us, red light all down her length, and her field is filling.`,
  `"It's reached all of us," said the {name|Oolan Siphon}, "and we're sorry, and you should go now."`,
  `An Oolan Siphon is drifting down on us, and anything that comes inside her field loses its shields. She isn't hurrying, because she doesn't need to.`,
];
K['fleet.ool.capital.felled'] = [
  `The {name|Oolan Siphon} went dark from the bow back, light by light, and the water inside her froze as it spilled.`,
  `When the Oolan Siphon died, her drifters stopped where they were and apologised to us, one after another, before they went home.`,
  `The {name|Oolan Siphon} is gone. The Tide's enemies paid {amount|the bounty}, and the Tide itself said only that it had felt it.`,
];
K['fleet.ool.battle'] = [
  `An Oolan line drifted into {system|the system} on the current, slowly, in a bloom, and the {foeNation|home} ships couldn't get through its field.`,
  `The Tide has brought a line into {system|the system}. It isn't attacking so much as arriving, and everything near it is losing its shields.`,
  `Oolan ships are spreading through {system|the system}, unhurried, their lights gone red. The {foeNation|other} line is closing on them, which is a mistake.`,
];
K['fleet.rha.capital.hail'] = [
  `The {name|Rhask Pack-Lead} is on station with her pack around her, eating, by the sound of the comm. "You didn't run last time," her lead said. "Don't start."`,
  `The {name|Rhask Pack-Lead} is in {system|the system}. Her coursers came out to look at us, close and fast, and went back to her when they'd seen enough.`,
  `"Hunt's not you today," the {name|Rhask Pack-Lead} told us. "Eat well." Then her pack went back to circling her.`,
  `The {name|Rhask Pack-Lead}'s pack ran a loop round us, testing, and broke off when we held our course.`,
];
K['fleet.rha.capital.dread'] = [
  `The {name|Rhask Pack-Lead} has called her pack, and it's coming in on us from every side. Brisk: "Hold the course. If we run, they'll never stop."`,
  `"Pack. That one," the {name|Rhask Pack-Lead} said, and her coursers came off her like sparks.`,
  `The {name|Rhask Pack-Lead} is hunting us, and she's faster than we are. The whole pack is calling to each other on an open channel about who eats first.`,
];
K['fleet.rha.capital.felled'] = [
  `The {name|Rhask Pack-Lead} went down, and her pack didn't scatter. They circled her wreck and wouldn't leave it, and we let them be.`,
  `The {name|Rhask Pack-Lead} is dead by our hand. Every pack in the Ranges will hear it before we're out of the system, and they'll want the hunt for themselves.`,
  `The {name|Rhask Pack-Lead} is gone. The Ranges' enemies paid {amount|the bounty}, and the Ranges will want to know whose ship held its course against her.`,
];
K['fleet.rha.battle'] = [
  `A Rhask battle line came into {system|the system} at a run, packs out ahead, and went straight for the {foeNation|home} line's flank.`,
  `The Ranges have sent packs into {system|the system}. They're testing the {foeNation|home} line's screen in the same place, again and again.`,
  `Rhask ships everywhere in {system|the system}, calling to each other. The {foeNation|other} line is holding its course, which is the right thing to do with them.`,
];
K['fleet.tol.capital.hail'] = [
  `The {name|Tolm Reefholder} is parked against the biggest rock in {system|the system}, her line in booths around her. Her captain knocked twice on the channel before she said good day.`,
  `"Good plate," the {name|Tolm Reefholder} said as we passed, and asked us to keep it in good order.`,
  `A Tolm Reefholder is on station, as big as a yard, with salvage boats crawling all over her. She measured us from a long way off and let us go by.`,
  `The {name|Tolm Reefholder}'s yard boss called across to ask what we'd paid for our bays, and to say she'd pay more, whenever we liked.`,
];
K['fleet.tol.capital.dread'] = [
  `The {name|Tolm Reefholder} has measured us and liked the measurement. She's coming in sideways with her grapples out.`,
  `"That's a good hull. It'll make a better shell," said the {name|Tolm Reefholder}, and closed on us.`,
  `A Tolm Reefholder is between us and the jump point. She outweighs everything we carry, and she's in no hurry.`,
];
K['fleet.tol.capital.felled'] = [
  `The {name|Tolm Reefholder} broke open along her keel. Before she'd stopped drifting, every Tolm boat in range was on her, cutting.`,
  `The Tolm Reefholder is finished. Her crew got off in the boats and stood off to watch the salvagers take her, and didn't interfere.`,
  `The {name|Tolm Reefholder} is ours, or her wreck is. The Holds' enemies paid {amount|the bounty}, and the Holds will be after the plate.`,
];
K['fleet.tol.battle'] = [
  `A Tolm line came into {system|the system} sideways, the way they come, and put a rock at its back before it fired a shot.`,
  `The Holds have brought their line into {system|the system}, and the {foeNation|home} ships are being measured, one by one, from range.`,
  `Tolm ships in {system|the system}, cutters out. Whatever the {foeNation|home} line loses today, the Holds mean to strip.`,
];

// ---- the seven titans: dock talk before one is seen, the moment the sky fills, its moods, its signature, its fall
// The Sovereign: the Federation's, eleven hundred long, fourteen hardpoints, missiles by the broadside
K['titan.sovereign.rumour'] = [
  `A ferry hand at the port said, after a long pause, that {name|the Sovereign} is out, in {system|Federation space}. He asked if we were going that way, and hoped not.`,
  `"The Sovereign's left the yard," a schoolteacher in the bar told us. "My brother's aboard, one of eleven thousand. They don't let them write while she's out."`,
  `Every Federation office on the lane has a notice up: {name|the Sovereign} is in {system|their space} and all traffic is to give way. Underneath, someone's chalked the odds.`,
  `A gambler at the bar has a book on where {name|the Sovereign} will be seen next. He's giving short odds on {system|the capital}.`,
];
K['titan.sovereign.arrive'] = { by: 'mood',
  hostile: [`{name|The Sovereign} is in {system|the system}, and her plot has our registry on it. Every cutter in her shadow has turned the same way.`,
    `{name|The Sovereign} came out of the jump in {system|the system} with her warrant already broadcasting, and our registry is in it.`],
  ally: [`{name|The Sovereign} is here, and her signals officer hailed us by registry, warmly, as a friend of the Federation, and asked if we needed anything.`],
  _: [
    `{name|The Sovereign} came out of the jump in {system|the system} and kept on coming. Imber stopped what he was doing to watch her length go past, and it took a while.`,
    `{name|The Sovereign} is in {system|the system}. Fourteen hardpoints down one flank alone, Brisk says, and a wing of cutters in her shadow that would be a fleet anywhere else.`,
    `{name|The Sovereign} is holding station over {system|the system}, and the traffic has all moved to the far side of the lane. Joss came up from the galley to look and stood there holding the ladle.`,
  ],
};
K['titan.sovereign.hostile'] = [
  `{name|The Sovereign} has turned toward us. A voice on her channel read the warrant, quietly, to the end, like a sentence being passed.`,
  `{name|The Sovereign} is coming about to face us, and it takes her a full minute. We spent it plotting the way out.`,
  `Missile doors are opening down the whole of {name|the Sovereign}'s flank, one after another, all of them on us.`,
];
K['titan.sovereign.ally'] = [
  `{name|The Sovereign} has come into our fight without hailing first. Her hardpoints opened down her whole length, and the ships we were fighting began to come apart.`,
  `"Federation vessel engaging in your support," said {name|the Sovereign}, the way you'd sign a form, and fired.`,
  `{name|The Sovereign} turned her flank on our enemies, and the light off her guns lit up our own bridge.`,
];
K['titan.sovereign.sig'] = [
  `{name|The Sovereign} fired a broadside, every tube on her flank at once, missiles enough to fill the scope.`,
  `Brisk saw the launch flare before the warning did: ten missiles off {name|the Sovereign}, spreading across every target she has.`,
  `{name|The Sovereign}'s missile doors all opened at once, and Pip said something we won't write down.`,
];
K['titan.sovereign.felled'] = [
  `{name|The Sovereign} broke over {system|the system}, and her wreck is a line of fire from one side of the scope to the other. Her enemies paid {amount|the bounty}, and the Federation will never forgive us.`,
  `We brought down {name|the Sovereign}. Imber sat down on his crate and didn't say anything for a long time.`,
  `{name|The Sovereign} is gone. Eleven thousand crew took to the boats, and the boats were still coming out of her an hour after.`,
];
K['titan.sovereign.fallen'] = [
  `{name|The Sovereign} has fallen in {system|the system}, to the {byName|enemy}. It's on every channel and no one believes it.`,
  `Word from {system|the front}: the {byNation|other} side brought down {name|the Sovereign}. A schoolteacher in the bar went very quiet and then left.`,
  `{name|The Sovereign} is down in {system|the system}. The Federation post has stopped taking letters for her crew.`,
];
K['titan.sovereign.depart'] = [
  `{name|The Sovereign} has gone back to the yard, and Federation traffic is moving again.`,
  `{name|The Sovereign} has left the Reach. The notices are coming down off the office walls.`,
  `They say {name|the Sovereign} jumped out an hour ago. The bookmaker at the port has paid out, and lost on it.`,
];
// the Aerie Ark: the Empire's, a nest that flies; it tows hulks home and moors them on its flanks
K['titan.ark.rumour'] = [
  `A Sirren at the bar said {name|the Aerie Ark} has left the high aerie and is touring {system|Aurelian space}. She said it slowly, word for word, the way they say a thing that matters.`,
  `"The Ark's out," a peddler shouted across the market. "Get your hull under cover." Half the stalls laughed, and the other half started packing.`,
  `Word on the lanes is that {name|the Aerie Ark} is out with a whole nest aboard, and that she's towing hulks home again.`,
  `The Sirren nurses at the port are singing. {name|The Aerie Ark} carries the court's chicks, they say, and she's out in {system|the Empire}.`,
];
K['titan.ark.arrive'] = { by: 'mood',
  hostile: [`{name|The Aerie Ark} is in {system|the system}, and every flight she carries has turned to look at us.`,
    `{name|The Aerie Ark} came into {system|the system} with her towing beams lit, and they swung toward us before her flights did.`],
  ally: [`{name|The Aerie Ark} is here, and her herald greeted us by registry, word for word, and remarked kindly on our paint.`],
  _: [
    `{name|The Aerie Ark} came into {system|the system} with her flights wheeling round her, hundreds of them, rising and settling like birds round a cliff.`,
    `{name|The Aerie Ark} is here. There are hulks moored all along her flanks, ships she's towed home, and lights in every one of them.`,
    `{name|The Aerie Ark} has taken the high perch over {system|the system}, and every Sirren ship in the lane has dropped below her, in order.`,
  ],
};
K['titan.ark.hostile'] = [
  `{name|The Aerie Ark} has us. Her towing beams are reaching out across {system|the system}, and we're the ship they're reaching for.`,
  `"The chicks will eat this season," said {name|the Aerie Ark}, the only thing she's said to us, and her flights came off her like smoke.`,
  `{name|The Aerie Ark} has picked the biggest ship in {system|the system} to take home, and it's ours.`,
];
K['titan.ark.ally'] = [
  `{name|The Aerie Ark} has come into our fight, and her flights went for the biggest enemy hull all at once, from every side.`,
  `{name|The Aerie Ark} put a tow beam on the ship that was on our stern and hauled it away from us, the way you'd take a toy off a child.`,
  `"We remember who helped us," said {name|the Aerie Ark}, and turned her beams on our enemies.`,
];
K['titan.ark.sig'] = [
  `{name|The Aerie Ark} has a line on us. Our drive's at full and we're going backwards.`,
  `A tow beam off {name|the Aerie Ark} took hold of us. Imber says the drive is fine, it's only being outpulled by something two thousand times our weight.`,
  `{name|The Aerie Ark}'s beam took us and started drawing us in toward her moorings, where the other hulks are.`,
];
K['titan.ark.felled'] = [
  `{name|The Aerie Ark} came down over {system|the system}, and her flights scattered south, every one, crying out on every channel.`,
  `When {name|the Aerie Ark} broke, the hulks moored along her came loose and drifted, and some of them still had crews.`,
  `{name|The Aerie Ark} is gone. The Empire's enemies paid {amount|the bounty}, and every Sirren alive will know our registry by spring.`,
];
K['titan.ark.fallen'] = [
  `{name|The Aerie Ark} has fallen in {system|the system}, to the {byName|enemy}. The Sirren at the port have stopped singing.`,
  `The news came in from {system|the front} that {name|the Aerie Ark} is down. A Sirren clerk repeated it to us three times, exactly, and then couldn't go on.`,
  `The {byNation|other} line brought down {name|the Aerie Ark} in {system|the system}. The flights she carried are going south without her.`,
];
K['titan.ark.depart'] = [
  `{name|The Aerie Ark} has gone home to the high aerie, her hulks with her.`,
  `The Sirren say {name|the Aerie Ark} has turned for home with the season. The courts will be quieter.`,
  `{name|The Aerie Ark} has left the Reach. The peddlers are unpacking again.`,
];
// the Long Sleeper: the Colonies', a Mesket ship that lies cold by a star for seasons; when it wakes, one shot
K['titan.sleeper.rumour'] = [
  `A Mesket gambler said, choosing every word, that {name|the Long Sleeper} is lying by a star in {system|Colonial space}, and has been since before anyone noticed.`,
  `"The Long Sleeper's out," a Mesket welder told us. "Lying cold in {system|the Colonies}. Go round, if you're going that way. Go well round."`,
  `The Colonial farms are talking about {name|the Long Sleeper} again. It lies in {system|their space} now, they say, the size of a moon's shadow, and it hasn't moved for days.`,
  `An old Mesket at the bar said {name|the Long Sleeper} lay in her grandmother's system for a whole season once, and never fired, and they still talk about the day it did.`,
];
K['titan.sleeper.arrive'] = { by: ['dormant', 'mood'],
  false: [
    `{name|The Long Sleeper} came into {system|the system} awake and warm, and moving. A Mesket pilot on the lane said she'd never seen it travel with its guns lit.`,
    `{name|The Long Sleeper} is here, and it isn't sleeping. The heat off it shows on the scope from across {system|the system}.`,
    `{name|The Long Sleeper} jumped in already warm, and turned, slowly, to look at everything in {system|the system} one ship at a time.`,
    `The Mesket in {system|the system} have all gone still. {name|The Long Sleeper} is here, and this time it's awake.`,
  ],
  hostile: [`{name|The Long Sleeper} is in {system|the system}, and every Mesket on the lane says it knows who we are. We're keeping well off it.`],
  ally: [`A Mesket pilot told us {name|the Long Sleeper} is in {system|the system}, and that it counts us a friend.`],
  _: [
    `{name|The Long Sleeper} lies by the star in {system|the system}, cold and still. On the scope it looks like a second planet.`,
    `There's something by the star in {system|the system} as long as a small moon and colder than the dark round it. That's {name|the Long Sleeper}, asleep.`,
    `{name|The Long Sleeper} is here, not moving. Traffic goes round it slowly and quietly, as if it might hear.`,
  ],
};
K['titan.sleeper.hostile'] = [
  `{name|The Long Sleeper} is turning toward us, slowly, and the heat coming off it reads on our hull sensors from here.`,
  `{name|The Long Sleeper} is awake, and looking at us. It hasn't hurried in a hundred years and it isn't hurrying now.`,
  `{name|The Long Sleeper} has its guns warm and its bow on us. Every Mesket channel in {system|the system} has gone silent.`,
];
K['titan.sleeper.ally'] = [
  `{name|The Long Sleeper} has woken for us. It turned, very slowly, and fired once, and the ship that was on our stern wasn't there any more.`,
  `{name|The Long Sleeper} came into our fight warm, for the first time anyone here can remember, and it was on our side.`,
  `A Mesket on the channel said, out of breath, that {name|the Long Sleeper} has chosen us, and that it doesn't choose often.`,
];
K['titan.sleeper.sig'] = [
  `{name|The Long Sleeper} fired. One shot. The sky went white, and when it came back, half our shields were gone.`,
  `One shot from {name|the Long Sleeper}, after a long wait. Imber is reading the damage report and hasn't said a word yet.`,
  `{name|The Long Sleeper} has fired its great gun, and we're still flying, though the hull is warm all down one side.`,
];
K['titan.sleeper.wake'] = [
  `{name|The Long Sleeper} is waking. Light is moving under its plating, slowly, from the stern forward.`,
  `{name|The Long Sleeper} has woken, and every heater it has came on at once. The scope can't read past the heat.`,
  `Something in {system|the system} that hasn't moved in a hundred years has started to move. {name|The Long Sleeper} is awake.`,
  `{name|The Long Sleeper} is coming awake, and it's turning, and it's turning toward whatever woke it.`,
];
K['titan.sleeper.felled'] = [
  `{name|The Long Sleeper} is dead in {system|the system}. It went cold the way it lived, slowly, and the light under its plating went out last.`,
  `We brought down {name|the Long Sleeper}. The Mesket on the lane have stopped speaking to anyone, us most of all.`,
  `{name|The Long Sleeper} is wreckage. The Colonies' enemies paid {amount|the bounty}, and the clutch-families will hold it against us for generations.`,
];
K['titan.sleeper.fallen'] = [
  `{name|The Long Sleeper} has fallen in {system|the system}, to the {byName|enemy}. The Colonial channels have gone quiet, the way a Mesket goes quiet in the cold.`,
  `Word from {system|the Colonies}: {name|the Long Sleeper} was caught asleep and killed there. The Mesket are saying it should never have been woken.`,
  `{name|The Long Sleeper} is down. A Mesket at the bar said it had lain in one place or another since before the Colonies had a name.`,
];
K['titan.sleeper.depart'] = [
  `{name|The Long Sleeper} has gone out of the Reach, as slowly as it came.`,
  `They say {name|the Long Sleeper} has moved on somewhere colder. The Colonial lanes are busier already.`,
  `{name|The Long Sleeper} has left. A Mesket ferry hand told us, very quietly, that it's never really gone, only further off.`,
];
// the Hive Ship: the Concord's, a brood that flies, drones by the thousand
K['titan.hive.rumour'] = [
  `The Kessin yards have gone quiet, a welder told us, because {name|the Hive Ship} has left them and every hand is aboard her. She's out in {system|Concord space}.`,
  `"The Hive Ship has been entered as active," a Kessin clerk read off the board, "in {system|Concord space}, and all traffic is to report."`,
  `A Kessin at the bar said {name|the Hive Ship} is out with a whole brood aboard, twelve twelves of twelves, and that she'd like to see it once before she's old.`,
  `They say {name|the Hive Ship} is moving through {system|Concord space}, and that her drones hide the stars round her like a cloud.`,
];
K['titan.hive.arrive'] = { by: 'mood',
  hostile: [`{name|The Hive Ship} is in {system|the system}, and every one of her drones has turned to face us at once.`,
    `{name|The Hive Ship} came out of the jump in {system|the system} with her flanks already open, and her first wave is on our heading.`],
  ally: [`{name|The Hive Ship} is here, and she's entered us on her roster as a useful ship. A Kessin officer told us so, proudly, as if it were a medal.`],
  _: [
    `{name|The Hive Ship} is here in {system|the system}, and the space round her is full of drones, thousands, all turning the same way at the same moment.`,
    `{name|The Hive Ship} came out of the jump, and her ring of drones came out after her, in order, for most of a minute.`,
    `{name|The Hive Ship} is on station over {system|the system}. Every Kessin ship in the lane has gone to join her, and they're taking their places without a word.`,
  ],
};
K['titan.hive.hostile'] = [
  `{name|The Hive Ship} has opened her flanks. There are more drones coming out of her than we have rounds for.`,
  `"The hive has decided," said {name|the Hive Ship}, and her drones came off her in waves of ten.`,
  `{name|The Hive Ship} is boxing us in, wing by wing, a whole system's worth of ships moving as one.`,
];
K['titan.hive.ally'] = [
  `{name|The Hive Ship} has joined our fight, and her drones went over us like a tide and onto the other side.`,
  `"Assistance, as entered," said {name|the Hive Ship}, and every ship near us that wasn't ours found itself boxed in.`,
  `{name|The Hive Ship} turned her swarm on our enemies, and the scope filled up with drones, counted and in order.`,
];
K['titan.hive.sig'] = [
  `{name|The Hive Ship}'s flanks opened and the drones poured out, ten to a wave, and kept coming.`,
  `The scope can't count what's coming off {name|the Hive Ship}. Brisk has given up counting and is just firing.`,
  `{name|The Hive Ship} is launching drones in waves, one every few seconds, all of them on us.`,
];
K['titan.hive.felled'] = [
  `{name|The Hive Ship} came apart over {system|the system}, and every drone she had went still in the same moment and drifted.`,
  `{name|The Hive Ship} is dead. The Concord has entered it, and our registry with it, under a heading they've never needed before.`,
  `{name|The Hive Ship} is gone, and a whole brood with her. The Concord's enemies have paid {amount|the bounty}, and the Kessin will follow this matter to its end.`,
];
K['titan.hive.fallen'] = [
  `{name|The Hive Ship} has fallen in {system|the system}, to the {byName|enemy}. The Kessin at the port have stopped work, all of them, at once.`,
  `Word from {system|the front}: {name|the Hive Ship} is down. A Kessin clerk read the losses out to the bar in order, and it took an hour.`,
  `They say the {byNation|other} side brought down {name|the Hive Ship} in {system|the system}. Every Kessin office in the Reach has turned its lamps down.`,
];
K['titan.hive.depart'] = [
  `{name|The Hive Ship} has gone back to the first hive, and her drones with her.`,
  `{name|The Hive Ship} has left the Reach, and the Kessin yards are working again.`,
  `The Concord says {name|the Hive Ship} has been entered as returned. That's all the notice gave.`,
];
// the Bloom: the Tide's; it does not speak. Everything said here is said about it
K['titan.bloom.rumour'] = [
  `An Oolan salvager said, very low, that {name|the Bloom} has come up out of the deep water and is drifting through {system|the Tide}. Her light went pale while she told it.`,
  `"The Bloom's up," an Oolan nurse told the bar. "You'll know it when you see it. You'll feel it before that."`,
  `They say {name|the Bloom} is drifting in {system|Oolan space}. The Oolan at the port all went one colour when they heard, and it wasn't one we'd seen before.`,
  `An old Oolan at the port said {name|the Bloom} rises once in a lifetime, and that she's seen it rise three times.`,
];
K['titan.bloom.arrive'] = { by: 'mood',
  hostile: [`{name|The Bloom} is here, and its light has gone red from one edge to the other.`,
    `{name|The Bloom} rose into {system|the system} dark red, and the Oolan ships in the lane have all drifted away from us.`],
  ally: [`{name|The Bloom} is drifting through {system|the system}, and as it passed us its light turned gold all down one side, the side facing us.`],
  _: [
    `{name|The Bloom} is in {system|the system}. It fills the forward screen with slow light, gold and violet, opening and closing like something breathing.`,
    `{name|The Bloom} drifted in on no heading at all. Every instrument aboard is humming, and so is the hull.`,
    `{name|The Bloom} is here, wider than the system's star looks from the pad. Pip has been at the forward port for an hour and won't come away.`,
  ],
};
K['titan.bloom.hostile'] = [
  `{name|The Bloom} is drifting toward us. Everything inside the edge of its light is losing power, and we're nearly at the edge.`,
  `{name|The Bloom} has turned red and is closing, slowly. It hasn't said anything, and we don't think it will.`,
  `The light off {name|the Bloom} is all round us now, deep red, and the hull is ringing with it.`,
];
K['titan.bloom.ally'] = [
  `{name|The Bloom} drifted into our fight without a word, and the ships we were fighting went dark one after another.`,
  `{name|The Bloom}'s light went over our enemies like a tide coming in, and their shields went out with it.`,
  `{name|The Bloom} is with us. Its light is warm gold on our side, and red on theirs.`,
];
K['titan.bloom.sig'] = [
  `{name|The Bloom} pulsed. Every screen aboard went white and came back with our shields lower.`,
  `A wave of light came off {name|the Bloom} and went through us, and Imber says nothing's broken, though he doesn't sound sure.`,
  `{name|The Bloom} has pulsed again. Each time the light goes out from it, everything near it goes dark for a moment.`,
];
K['titan.bloom.felled'] = [
  `{name|The Bloom} went out. The light faded from the edges inward, very slowly, and the dark where it had been was the biggest dark we've ever seen.`,
  `We brought down {name|the Bloom}. Every Oolan in {system|the system} has gone grey, and none of them will speak to us.`,
  `{name|The Bloom} is dead, and the Tide's enemies have paid {amount|the bounty} for it. The Oolan say it will take the deep water a lifetime to feel all of this.`,
];
K['titan.bloom.fallen'] = [
  `{name|The Bloom} has gone out in {system|the system}, brought down by the {byName|enemy}. The Oolan at the port have all gone the same grey.`,
  `Word from {system|the Tide}: {name|the Bloom} is dead. An Oolan ferry hand told us, slowly, that it hasn't reached all of her yet, and she doesn't want it to.`,
  `They say the {byNation|other} line killed {name|the Bloom} in {system|the system}. The Oolan in the bar turned their lights off, every one.`,
];
K['titan.bloom.depart'] = [
  `{name|The Bloom} has gone down into the deep water again.`,
  `{name|The Bloom} has left the Reach, and the instruments have stopped humming.`,
  `The Oolan say {name|the Bloom} has sunk out of sight and won't rise again for a long time, and they say it without any hurry.`,
];
// the Packmother: the Ranges', a whole brood of packs, and the young flying with her
K['titan.packmother.rumour'] = [
  `A Rhask nurse at the bar said {name|the Packmother} is out hunting in {system|the Ranges}, with every pack of her brood around her.`,
  `"The Packmother's running," a Rhask at the port told everyone, very fast. "In {system|the Ranges}. My sister's pack is with her. They'll eat well."`,
  `They say {name|the Packmother} is loose in {system|Rhask space}. The pirates on the lane are already moving the other way.`,
  `The Rhask in the port are all standing a little straighter. {name|The Packmother} is out, they say, and the young ones are flying with her.`,
];
K['titan.packmother.arrive'] = { by: 'mood',
  hostile: [`{name|The Packmother} is in {system|the system}, and her packs have our scent. They're spreading out.`,
    `{name|The Packmother} came out of the jump already hunting, and the first pack off her went wide round our stern.`],
  ally: [`{name|The Packmother} is here, and her packs ran alongside us for a while, calling us pack-mate on the open channel.`],
  _: [
    `{name|The Packmother} came into {system|the system} at a run, and her packs ran rings round her, calling, hundreds of voices on one channel.`,
    `{name|The Packmother} is here. Her packs came out to look at us, close and fast, and went back to her when she called.`,
    `{name|The Packmother} is crossing {system|the system} with her young ones flying on her flanks, and every other ship in the lane has stopped to let her pass.`,
  ],
};
K['titan.packmother.hostile'] = [
  `{name|The Packmother} said "That one. All of you." Every pack she has turned on us.`,
  `{name|The Packmother} is hunting us. She's faster than we are, and her packs are already on both flanks.`,
  `Packs are coming off {name|the Packmother} four at a time, and every one of them is calling about who eats first.`,
];
K['titan.packmother.ally'] = [
  `{name|The Packmother} has joined our hunt. Her packs went past us at a run and onto the other side, and the other side ran, which was a mistake.`,
  `"Pack-mate," said {name|the Packmother}, once, on the open channel, and turned every pack she had on our enemies.`,
  `{name|The Packmother} is fighting beside us. Her young ones are flying on our flanks, close enough to see their crests.`,
];
K['titan.packmother.sig'] = [
  `{name|The Packmother} has sent every pack she has at once, all at the same target, and the target is us.`,
  `All her packs came off {name|the Packmother} together, boosting, calling, straight for our bow.`,
  `{name|The Packmother} called once, and every pack in range answered and came for us.`,
];
K['titan.packmother.felled'] = [
  `{name|The Packmother} is down. Her packs won't leave her. They're circling the wreck and calling, and they'll be there for days.`,
  `We brought down {name|the Packmother}. Every Rhask in the Reach will want to hunt us now, for her.`,
  `{name|The Packmother} broke apart over {system|the system}. The Ranges' enemies paid {amount|the bounty}, and the Ranges will remember whose ship held against her.`,
];
K['titan.packmother.fallen'] = [
  `{name|The Packmother} has fallen in {system|the system}, to the {byName|enemy}. The Rhask at the port are all asking the same thing: who held, and who ran.`,
  `A courier out of {system|the Ranges} says {name|the Packmother} is dead, and every pack she had is hunting the ones who did it.`,
  `They say the {byNation|other} line brought down {name|the Packmother} in {system|the system}. A Rhask at the bar put his dish down and didn't eat.`,
];
K['titan.packmother.depart'] = [
  `{name|The Packmother} has gone back to the great nest, her packs with her.`,
  `{name|The Packmother} has left the Reach. The pirates are coming back onto the lanes.`,
  `The Rhask say {name|the Packmother} has gone home to the nest with a good season's hunting. They sound proud of her.`,
];
// the Shell-Fortress: the Holds'; a Tolm elder whose shell is a station, with docks on its back and people in them
K['titan.shell.rumour'] = [
  `A Tolm salvager told the whole bar that {name|the Shell-Fortress} has moved, for the first time in forty years. She's out in {system|the Holds}.`,
  `"The old one's walking," a Tolm said, shortly. He meant {name|the Shell-Fortress}, the elder whose shell is a station, and he meant she was in {system|the Holds}.`,
  `They say {name|the Shell-Fortress} is out in {system|Tolm space}, eating wrecks. Every salvage crew on the lane is going the other way.`,
  `A Tolm ferry hand says her grandmother keeps a booth on {name|the Shell-Fortress}, and that the elder inside hasn't moulted in two hundred years.`,
];
K['titan.shell.arrive'] = { by: 'mood',
  hostile: [`{name|The Shell-Fortress} is in {system|the system}, and she's measuring us from a very long way off.`,
    `{name|The Shell-Fortress} came into {system|the system} sideways with her claws already open, and turned the open side toward us.`],
  ally: [`{name|The Shell-Fortress} is here, and the elder knocked twice on the channel, slowly, and asked how our plate was keeping.`],
  _: [
    `{name|The Shell-Fortress} has come into {system|the system}, sideways, as big as a yard. There are docks on her back, and lights in them, and people.`,
    `{name|The Shell-Fortress} is here: a station with a Tolm elder living at the middle of her, and she moves. Joss went quiet when he saw her.`,
    `{name|The Shell-Fortress} has settled against the biggest rock in {system|the system}, and every Tolm boat in the lane is queueing to touch her.`,
  ],
};
K['titan.shell.hostile'] = [
  `{name|The Shell-Fortress} has measured us and found us small. She's coming in sideways, and her claws are opening.`,
  `"Good plate," said the elder in {name|the Shell-Fortress}, in a voice that came through our hull. "I'll have it."`,
  `{name|The Shell-Fortress} is between us and every way out, and she's heavier than everything else in {system|the system} put together.`,
];
K['titan.shell.ally'] = [
  `{name|The Shell-Fortress} has come into our fight, and she took the ship on our stern in one claw, sideways, without hurrying.`,
  `The elder in {name|the Shell-Fortress} knocked twice on the channel and joined our fight. Whatever we were fighting is salvage now.`,
  `"Wall at your back," said {name|the Shell-Fortress}, and put herself behind us.`,
];
K['titan.shell.sig'] = [
  `A claw the size of our ship came off {name|the Shell-Fortress} and took a piece of us.`,
  `{name|The Shell-Fortress} has her claw on us, and she's peeling plate off our hull as if it were a shell she'd found.`,
  `{name|The Shell-Fortress} tore a fitting off us and took it in. Joss says she'll put it somewhere on herself and keep it.`,
];
K['titan.shell.felled'] = [
  `{name|The Shell-Fortress} cracked open over {system|the system}, and the elder inside her came out into the dark, soft and very old, and was gone.`,
  `{name|The Shell-Fortress} is broken, and every Tolm boat in the Holds is coming for the wreck, slowly, the way they come to bury someone.`,
  `{name|The Shell-Fortress} is ours, what's left of her. The Holds' enemies paid {amount|the bounty}, and the Holds will queue for that shell for a hundred years.`,
];
K['titan.shell.fallen'] = [
  `{name|The Shell-Fortress} has fallen in {system|the system}, to the {byName|enemy}. The Tolm at the port knocked twice on the bar, all together, and then left.`,
  `{name|The Shell-Fortress} is cracked open in {system|the Holds}. A Tolm at the bar said the elder was the oldest of them, and stopped there.`,
  `They say the {byNation|other} side broke {name|the Shell-Fortress} in {system|the system}. The salvage queue for her is already a thousand long.`,
];
K['titan.shell.depart'] = [
  `{name|The Shell-Fortress} has gone home to the deep yard.`,
  `{name|The Shell-Fortress} has left the Reach, slowly, sideways, her docks lit all the way.`,
  `The Tolm say {name|the Shell-Fortress} has settled back against her rock in the deep yard, and won't move again for years.`,
];
// the Captain's Log
K['saga.titan-felled'] = [
  `We brought down {name|a titan} in {sys|this system}. We watched the wreck burn for a long time before anyone spoke.`,
  `{name|A titan} fell to us in {sys|this system}, the biggest thing we've ever fought and the biggest bounty in the Reach.`,
  `Brought down {name|a titan} in {sys|this system}. Every nation in the Reach had heard by morning.`,
  `{name|A titan} came apart over {sys|this system}, and we were the ones who did it.`,
];

// ======================================================================================== piracy
// docs/PIRACY.md §6 (sim.js round thirteen): floating cargo, real plunder, the pirate path. Speakers rolled first
// (.ev-idle-work/lore/r5/rolls4.txt). <people> is the merchant's (or the patrol's nation's) people. The demand is ours,
// voiced by the crew or by Teller; the surrender is the merchant's own card, in her people's manner.
// ---- canisters
K['can.taken'] = [
  `Scooped a canister of {goods|cargo} out of the drift, {nWord|a few} ton{s|s} of it, a little scorched.`,
  `Took {nWord|a few} ton{s|s} of {goods|cargo} aboard from a canister still turning in the wreck's drift.`,
  `Brought a canister in through the cargo lock: {goods|cargo}, and no owner's mark on it now.`,
  `{nWord|A few} ton{s|s} of {goods|cargo} from a canister. It's on the manifest as found at sea.`,
  `Pip went out on a line for the canister of {goods|cargo} and came back grinning.`,
];
K['can.full'] = [
  `The hold's full. {nWord|Several} ton{s|s} of {goods|cargo} went drifting past in a canister, and we watched it go.`,
  `No room aboard for the canister of {goods|cargo}. It's still out there, turning.`,
  `We had to leave {nWord|several} ton{s|s} of {goods|cargo} in the drift. The hold's packed to the hatch.`,
];
K['can.returned'] = [
  `Recovered a merchant's jettisoned {goods|cargo} and sent word to the owners. They paid {amount|the finder's share}, and seemed surprised.`,
  `Handed back {nWord|several} ton{s|s} of {goods|cargo} that was cut loose in the fight. The owners paid {amount|a finder's fee}.`,
  `The canister of {goods|cargo} had an owner's mark on it, so it went back. Finder's share: {amount|a small fee}.`,
];
K['can.others'] = { by: 'people',
  crust: [`{name|A Tolm boat} dropped everything to reach the canister of {goods|cargo} first, and got it.`, `{name|A Tolm crew} had a cutter on the canister before it stopped spinning.`],
  human: [`{name|A hauler} picked up the canister of {goods|cargo} and broadcast that salvage law was on her side.`, `{name|Another ship} scooped the {goods|cargo} and made off with it before anyone could argue the price.`],
  insect: [`{name|A Kessin ship} logged the canister of {goods|cargo}, then took it aboard, in that order.`, `{name|A Kessin ship} took the canister and read out the contents on an open channel, for the record.`],
  lizard: [`{name|A Mesket hauler} came over for the canister of {goods|cargo} slowly, and took it while the rest of us were busy.`, `{name|A Mesket crew} picked up the {goods|cargo} we'd have had, and turned for the star.`],
  raptor: [`{name|A Rhask ship} took the canister of {goods|cargo} and called its pack over to share it out.`, `{name|A Rhask ship} ran the canister down as if it were prey, and had it.`],
  avian: [`{name|A Sirren ship} took the canister of {goods|cargo}, and remarked on what she'd found inside it.`, `{name|A Sirren crow-flight} picked the canister clean of anything bright and left the rest drifting.`],
  jelly: [`{name|An Oolan ship} drifted into the canister of {goods|cargo} and took it in, unhurried.`, `{name|An Oolan ship} took the canister, slowly, and said sorry on the open channel for taking it.`],
  _: [`{name|Another ship} picked up the canister of {goods|cargo} before we could.`, `Someone else got to the {goods|cargo} first.`, `{name|A passing ship} scooped up the canister we were making for.`],
};
// ---- fittings taken at sea
K['kit.bay'] = [
  `The {name|fitting} we took went straight into an empty bay. Imber says it fits, near enough.`,
  `Fitted the {name|captured fitting} into an empty bay. It was someone else's yesterday.`,
  `Imber bolted the {name|fitting} into the spare bay and sat on a crate to admire it.`,
];
K['kit.hangar'] = [
  `The {name|fitting} has gone home to the hangar for the {ship|other ship}'s empty bay.`,
  `Sent the {name|fitting} back to the hangar. The {ship|other ship} has a bay waiting for it.`,
  `The {name|fitting} doesn't fit us, but it fits the {ship|ship in the hangar}, so it's on its way there.`,
];
K['kit.held'] = [
  `Stowed the {name|fitting} in the hold to sell at the next port, since nothing aboard takes it.`,
  `The {name|fitting} is lashed down in the hold until we find a buyer.`,
  `No bay for the {name|fitting}. It's crated, and we'll sell it where no one asks where it came from.`,
];
K['kit.sold'] = [
  `Sold {nWord|the} fitting{s|s} taken at sea for {amount|a fair price} at {planet|the port}.`,
  `The yard at {planet|the port} bought what we'd taken at sea, {nWord|several} fitting{s|s}, for {amount|half what they're worth}.`,
  `{nWord|Several} fitting{s|s} off other people's ships sold at {planet|the port} for {amount|a fair price}, to a buyer who didn't ask whose they'd been.`,
];
// ---- boarding takes what is aboard
K['plunder.cargo'] = { by: 'fitted',
  yes: [
    `Boarded {name|her}: {goods|her cargo} across into our hold, and her {fitting|best fitting} cut out of its bay.`,
    `{name|The prize} gave up {goods|her hold} to our boarders. Brisk brought the {fitting|fitting} back himself, on a trolley.`,
    `Our boarders took {goods|her cargo} off {name|the prize}, and Imber went over himself for the {fitting|fitting}.`,
  ],
  _: [
    `Boarded {name|her} and took {goods|what she carried} into the hold.`,
    `Our boarders came back from {name|the prize} with {goods|her cargo} and whatever was in her strongbox.`,
    `Stripped {name|her} of {goods|her cargo}. The boarders say her crew didn't argue.`,
  ],
};
K['plunder.empty'] = [
  `Boarded {name|her} and found the hold swept out, as if somebody had got there first.`,
  `{name|The prize}'s hold was empty, bare deck and a smell of old grain. The boarders took what was in the strongbox.`,
  `Nothing in {name|the prize}'s hold worth carrying. The strongbox was another matter.`,
];
K['plunder.overflow'] = [
  `{nWord|Several} more ton{s|s} than the hold takes went over the side in canisters.`,
  `The hold's full and the rest of her cargo is drifting, {nWord|several} ton{s|s} of it.`,
  `We couldn't take it all. {nWord|Several} ton{s|s} went out of the lock into the drift.`,
];
K['plunder.marines'] = [
  `The {name|big mount} on her was too heavy to cut free without marines, so we left it.`,
  `Imber looked at the {name|mount} and said it'd take a squad of marines and a day to get loose, so it stayed.`,
  `Couldn't shift her {name|heavy mount}. That takes marines, and we haven't any aboard.`,
];
// ---- the demand (ours), the surrender card (hers), the refusal, and the reply
K['raid.demand.human'] = [
  `Brisk hailed {name|her} in his customs voice: "Heave to. The cargo comes across and the ship goes home. That's the whole offer."`,
  `Teller, on the open channel to {name|her}: "Cut your drive and open your hold. You keep the ship and most of the cargo."`,
  `We hailed {name|the merchant}: heave to, part of the hold or all of it, her choice. Her captain asked how much "part" was.`,
  `"Heave to, and price your hold," Brisk told {name|her}. "We'll take what it's worth to you not to be shot at."`,
];
K['raid.demand.insect'] = [
  `Teller hailed {name|the Kessin ship} in their manner, business first: "This is a demand. Heave to. Part of your hold, itemised, and you may go."`,
  `Brisk read our demand to {name|the Kessin ship} like a notice: drive off, hold open, list attached.`,
  `We told {name|the Kessin ship} what we wanted, in order: first stop, then open the hold, then go home.`,
  `"Your hive will be told it was a demand, not a loss," Teller said to {name|the Kessin ship}. "Heave to."`,
];
K['raid.demand.lizard'] = [
  `Teller hailed {name|the Mesket hauler}: "Heave to. Drop part of the hold the way you would to run, and we'll let you go warm."`,
  `"You'd drop it anyway, so drop it here," Brisk told {name|the Mesket hauler}, and gave her a heading to cut it loose on.`,
  `We hailed {name|the Mesket hauler} and told her to cut part of her freight loose. Brisk added that we'd leave her the heater.`,
  `"Heave to. It's cold out here, and we'll be quick," Teller told {name|the Mesket hauler}.`,
];
K['raid.demand.raptor'] = [
  `Teller hailed {name|the Rhask freighter}: "Heave to and hold your course. Don't run, and we won't chase."`,
  `Brisk, to {name|the Rhask freighter}: "Part of your hold, and your pack never hears you were stopped."`,
  `We told {name|the Rhask freighter} to stand and open her hold. Brisk added, for her benefit, that we'd sooner not chase her.`,
  `"Stand where you are, cut the drive, open the hold," Teller told {name|the Rhask freighter}, all in one breath.`,
];
K['raid.demand.avian'] = [
  `Teller hailed {name|the Sirren ship}: "Heave to. Part of your hold, and we'll not mark your paint."`,
  `"Heave to. We want your cargo, not your hull," Brisk told {name|the Sirren ship}, fast, before she could climb.`,
  `We hailed {name|the Sirren ship}: heave to and give up part of the hold. She said our registry back to us, word for word, before she answered.`,
  `Teller to {name|the Sirren ship}: "You'll remember this, we know. Remember that we let you go. Heave to."`,
];
K['raid.demand.crust'] = [
  `Teller hailed {name|the Tolm boat}: "Heave to. We want the hold, not your plate, and your plate stays on."`,
  `Brisk told {name|the Tolm boat} we'd measured her and she'd measured us, and we were the bigger, so open the hold.`,
  `We told {name|the Tolm boat} to heave to and give up part of her hold. She asked, straight away, whether we meant her fittings too.`,
  `"Heave to. Hold open. We'll not touch a plate on you," Teller said to {name|the Tolm boat}, once, the way they like a thing said.`,
];
K['raid.demand.jelly'] = [
  `Teller hailed {name|the Oolan ship}, gently, from a long way off: "Please don't startle. Heave to, and give up part of your hold."`,
  `We kept our distance and told {name|the Oolan ship} to heave to. Too close, and she'd shock us before she'd decided anything.`,
  `Brisk to {name|the Oolan ship}: "No hurry. Part of the hold, whenever it's reached all of you."`,
  `"Heave to, and keep your charge in," Teller told {name|the Oolan ship}. "We want the cargo, nothing else."`,
];
K['raid.surrender.human'] = [
  `"Fine. You can have {nWord} ton{s}. Not a crate more, and I want that in writing."`,
  `"{nWord} ton{s}, and that's worth {amount}, which is more than you'd clear boarding us. I promise you that."`,
  `"Take part of it. I'll still make a profit on the rest, and I'd like that noted."`,
  `"All right, all right. Half. A third? A third, and we both go home happy."`,
  `"I'll give you {nWord} ton{s} and my word I never saw your registry, and the word's free."`,
];
K['raid.surrender.insect'] = [
  `"Surrendered, itemised: {nWord} ton{s}, valued at {amount}. Please sign for it."`,
  `"Item one, the hold, part. Item two, the strongbox, part. Item three, this vessel withdraws."`,
  `"We yield. A list follows of everything given up. It is in order."`,
  `"{nWord} ton{s}, counted twice. The hive will be told it was taken, not lost."`,
  `"The wing isn't here. This vessel alone yields. The cargo is listed and the list is attached."`,
];
K['raid.surrender.lizard'] = [
  `"Take it. {nWord} ton{s}. We'd have dropped it to run anyway."`,
  `"No shame in it. Have the freight and let the boat go home warm."`,
  `"There. {nWord} ton{s} off the back. It'll grow again."`,
  `"It's cold out here and I'm slow. Have what you want and let me get to the star."`,
  `"All right. Cargo's going over the side now. Mind the crates, they're not lashed."`,
];
K['raid.surrender.raptor'] = [
  `"We won't run. Take {nWord} ton{s}, and the pack shares the loss."`,
  `"You stood your ground and so did we. That's {amount} for neither of us bleeding."`,
  `"We hold our course and yield. Don't say we ran, because we didn't."`,
  `"Take your share. It'll be split even among my pack, the loss as well."`,
  `"Fine. {nWord} ton{s}. My nest-kin will want to know your registry."`,
];
K['raid.surrender.avian'] = [
  `"{nWord} ton{s}, and I'll remember the registry of the ship that took them."`,
  `"Take it. Please mind the paint when you come alongside."`,
  `"You said heave to, and I heave to. You said part of the hold. Part of the hold."`,
  `"The flock will hear about this, word for word. Take your {nWord} ton{s}."`,
  `"Have it, all of what you asked. I'll repeat exactly what you said to everyone I meet."`,
];
K['raid.surrender.crust'] = [
  `"{nWord} ton{s}. Not a plate. Not a fitting. Not a bolt more."`,
  `"Take the cargo, it's only cargo, and leave the shell alone."`,
  `"I hate this. You're the bigger shell. Take it and go before I change my mind."`,
  `"It's worth {amount} and I'm counting every crate as it goes. I'll want it back one day."`,
  `"Said once: take the hold, leave the frame."`,
];
K['raid.surrender.jelly'] = [
  `"It's reached all of me that we should give it up, and so we will, {nWord} ton{s}, slowly."`,
  `"You can see my light. It's steady. Take what you asked for and let us drift on."`,
  `"Please don't come any closer, and you can have the cargo. We'd hate to shock you."`,
  `"We'll give it up, and there's no need to hurry us, the crates are going out now."`,
  `"It's yours, and I'm sorry it isn't more, and I'm sorry about all of it."`,
];
K['raid.refuse.human'] = { by: 'guns',
  true: [`{name|The merchant} answered with her guns and a mayday on every channel. "Not for free, and not for you."`, `{name|The merchant} told us what her cargo was insured for, and then opened fire.`],
  false: [`{name|The merchant} ran for it, shouting her insurer's name into the mayday.`],
  _: [`{name|The merchant} wouldn't pay. She burned for the jump with a mayday out.`],
};
K['raid.refuse.insect'] = { by: 'guns',
  true: [`{name|The Kessin ship} declined the demand formally, then fired, in that order.`],
  false: [`"Demand refused. Assistance requested," said {name|the Kessin ship}, and ran for her wing.`],
  _: [`{name|The Kessin ship} refused, entered the refusal in her log, and turned for the nearest patrol.`, `{name|The Kessin ship} read our demand back as "noted, declined" and left at full burn.`],
};
K['raid.refuse.lizard'] = { by: 'guns',
  true: [`{name|The Mesket hauler} put her colour up and her guns out, and said she'd hold her rock.`],
  false: [`{name|The Mesket hauler} turned for the star at full burn and wouldn't answer.`],
  _: [`"Not my freight," said {name|the Mesket hauler}, and went.`, `{name|The Mesket hauler} took a long time to answer, and the answer was no.`],
};
K['raid.refuse.raptor'] = { by: 'guns',
  true: [`{name|The Rhask freighter} stood her ground and opened fire. "We don't yield to one ship."`],
  false: [`{name|The Rhask freighter} called her pack and ran toward them.`],
  _: [`{name|The Rhask freighter} refused, held her course and sent our registry to her nest-kin.`, `"No," said {name|the Rhask freighter}, and her crew all said it after her.`],
};
K['raid.refuse.avian'] = { by: 'guns',
  true: [`{name|The Sirren ship} said our demand back to us, exactly, then turned her turrets on us.`],
  false: [`{name|The Sirren ship} climbed away, calling our registry to every flight in range.`],
  _: [`{name|The Sirren ship} refused us, politely, and said she'd remember the demand.`, `{name|The Sirren ship} wouldn't, and said so in the Court manner, at length, while she ran.`],
};
K['raid.refuse.crust'] = { by: 'guns',
  true: [`{name|The Tolm boat} measured us, decided she'd keep her cargo, and came at us sideways.`],
  false: [`{name|The Tolm boat} put her stern plate to us and ran for the nearest rock.`],
  _: [`"No," said {name|the Tolm boat}, once.`, `{name|The Tolm boat} wouldn't part with a crate, and said she'd sooner be cracked open.`],
};
K['raid.refuse.jelly'] = { by: 'guns',
  true: [`{name|The Oolan ship}'s light went red, and she discharged at us before running, and said sorry afterwards.`],
  false: [`{name|The Oolan ship} drifted away from us, faster than we'd thought she could.`],
  _: [`{name|The Oolan ship} said it hadn't reached all of her yet, and turned to go.`, `{name|The Oolan ship} said no, slowly, and her light stayed steady while she said it.`],
};
K['reply.raid.accept'] = { by: 'people',
  crust: [`{name|The Tolm boat} let the cargo go one crate at a time, slowly, as if each one hurt.`],
  insect: [`{name|The Kessin ship} released the cargo in the order she'd listed it and left at the regulation speed.`],
  lizard: [`{name|The Mesket hauler} dropped the freight and was gone before the first canister reached us.`],
  human: [`{name|The merchant} cut the cargo loose and asked, as she went, whether we'd want to sell any of it back.`],
  raptor: [`{name|The Rhask freighter} let it go and left at an even pace, not running.`],
  avian: [`{name|The Sirren ship} released the cargo and said our registry once more before she climbed away.`],
  jelly: [`{name|The Oolan ship} let the canisters drift toward us and drifted the other way.`],
  _: [`{name|The merchant} cut the cargo loose toward us and made for the jump.`, `The canisters came across from {name|her}, and she went on her way lighter.`, `{name|The merchant} jettisoned what she'd offered, wired what was in the strongbox, and left.`],
};
K['reply.raid.board'] = [
  `{name|The merchant} heaved to, and our boarders went across.`,
  `Boarders away to {name|the merchant}, and she didn't fight it.`,
  `{name|The merchant} cut her drive and opened her locks. Brisk led the boarders over.`,
];
K['reply.raid.fight'] = [
  `No quarter for {name|the merchant}. Brisk opened up.`,
  `We fired on {name|the merchant} instead of taking what she offered.`,
  `{name|The merchant} offered terms and we didn't take them.`,
];
// ---- a nation that wants her sends its own patrol
K['raid.patrol.human'] = [
  `A {govNation|Federation} patrol jumped into the system with our registry on its warrant. There's {amount|a price} on us, and they mean to collect it.`,
  `{nWord|Two} {govNation|patrol} ship{s|s} came in looking for us by name. The warrant says {amount|a great deal}.`,
  `"Vessel under warrant, heave to," a patrol announced on every channel, and the vessel was us.`,
];
K['raid.patrol.insect'] = [
  `A Kessin patrol jumped in and began working its way toward us, on our trail.`,
  `"Your matter is open, and we are here to close it," said the Kessin patrol that came in on our heading.`,
  `{nWord|Twelve} Kessin ship{s|s} came in in formation, the warrant read aloud with our registry first.`,
];
K['raid.patrol.lizard'] = [
  `A Colonial patrol came in warm and slow, and settled across our lane to wait for us.`,
  `Mesket militia jumped in looking for us. They aren't chasing, only holding where we'll have to pass.`,
  `"You took from our farms," said a Colonial patrol, flatly, and closed.`,
];
K['raid.patrol.raptor'] = [
  `A Rhask patrol jumped in and spread out on our scent, calling to each other.`,
  `The Ranges have sent a pack after the price on us, {amount|a good one}, and it's already on our flanks.`,
  `A Rhask patrol came in hunting. They know what we took, and from whom.`,
];
K['raid.patrol.avian'] = [
  `An Aurelian patrol jumped in, said our registry aloud, and turned toward us in order of rank.`,
  `Sirren patrol ships came down on us from above. They have our demand, word for word, as evidence.`,
  `An Aurelian patrol has come for the price on us, {amount|a large one}, with its towing lines out.`,
];
K['raid.patrol.crust'] = [
  `A Tolm patrol came in sideways, cutters out. They mean to take back what we took, and some plate besides.`,
  `"You took from the Holds. We'll take from you," a Tolm patrol said, once.`,
  `A Holds patrol jumped in and measured us before it did anything else.`,
];
K['raid.patrol.jelly'] = [
  `An Oolan patrol drifted in on our heading, charged and in no hurry. It knows where we're going.`,
  `"We've come about what you took, and we're sorry about this, but we've come," said an Oolan patrol.`,
  `An Oolan patrol is drifting toward us, lights red, coils full.`,
];
// ---- stolen goods in port
K['raid.customs'] = [
  `Customs at {planet|the port} found the {goods|goods} had no papers and took {amount|their cut}.`,
  `{planet|The port}'s customs office kept {amount|a share} of the {goods|cargo} without papers.`,
  `The customs clerk at {planet|the port} took {amount|a cut} on the {goods|cargo} and didn't ask where it came from.`,
];
K['raid.fence'] = [
  `The fence at {planet|the haven} paid {amount|a premium} over what a lawful port would, and asked nothing.`,
  `"Table price," said the fence at {planet|the haven}, and paid {amount|a premium} over the odds.`,
  `Sold the hot cargo through the fence at {planet|the haven}. Our standing at the Table was worth {amount|something extra} there.`,
];
// ---- the Table's titles (NATION_TITLES.pir), and its work
K['pirate.title.0'] = [
  `The Table has heard of us. Orla Rusk sent word, with a drawing of our ship on the back: we're {title|known to the Table} now.`,
  `A Rhask at the haven bar told us the Table has named us {title|one of its own}. "You're owed a share now. Don't make them sorry."`,
  `Word from the Table: {title|we're known there}. A Tolm captain knocked twice on our hull at the haven to say so.`,
  `"{title|Owed a Share}," a haven barkeep said, sliding the glass over. "First one's on the house, and the rest aren't."`,
];
K['pirate.title.1'] = [
  `The Table has given us a chair: {title|a chair at the Table}. Orla Rusk drew it for us, an empty chair with our hull on it.`,
  `A Kessin quartermaster at the Table read out the vote, nine to three, and entered us as {title|a chair at the Table}.`,
  `They're calling us {title|a chair at the Table} in the havens now. A Mesket captain gave up her warm seat to us without being asked.`,
  `"{title|A chair}, pet," Orla Rusk said. "Sit in it. Mind the captains either side of you, they bite."`,
];
K['pirate.title.2'] = [
  `The Table has named us {title|its head}. Smiling Dunn didn't smile when it was read out.`,
  `{title|First at the Table}: that's the Table's word for us now. Every crew at the haven raised a glass, and some of them meant it.`,
  `A Sirren warlord at the Table said our registry aloud, all of it, and then the title, {title|head of the Table}, so every perch would hear.`,
  `Orla Rusk has drawn our ship at the head of her table. "{title|First Cut of the Table}," she said. "Don't get comfortable."`,
];
K['pirate.title.lost'] = [
  `The Table no longer calls us {title|one of its own}. Orla Rusk rubbed our ship out of her drawing.`,
  `Word from the havens: we've lost {title|our place at the Table}. Our chair has gone to a Tolm who'd been queueing for it.`,
  `"{title|Your chair} is gone, pet," Orla Rusk said. "Earn it back or don't come in."`,
  `The Table took back {title|the title}. A Rhask at the haven bar said it's because we've gone soft on the merchants.`,
];
K['haven.work.title'] = [
  `Raid: {nWord|three} {govNation|merchant} holds for the Table`,
  `Take {nWord|three} cargoes off {govNation|merchant} ships`,
  `The Table wants {nWord|three} {govNation|merchant} holds`,
  `Lighten {nWord|three} {govNation|merchant} haulers`,
];
K['haven.work.done'] = [
  `Done: {title|the Table's job}. Orla Rusk paid {amount|the fee} in cash, and drew a little hold on the back of the receipt.`,
  `Job done for the Table: {title|a raid}. They paid {amount|in full}, slowly, counting it out on the bar.`,
  `{amount|The fee} from the Table, for "{title|the job}". A Kessin quartermaster checked our tally twice before she paid.`,
  `The Table paid {amount|what it promised} for "{title|the job}". "Same again next week," said the barkeep who handed it over.`,
];

// @@late (tools splice add(), also(), mean() and met() statements in above this line)

// ====================================================================================== self-test
const FULL_CTX = { gov: 'fed', name: 'Halcyon Dawn', ship: 'Mule Freighter', hull: 'Falcon Corvette', planet: 'Velara Prime', system: 'Velara', galaxy: 'Vela Reach',
  amount: 12400, cargo: 'Medical Supplies', rank: 'Dangerous', rival: 'Ilse Varga', won: 2, lost: 3, meets: 6, tier: 3, mood: 'cocky', order: 'trader', trait: 'war',
  n: 4, arch: 'ace', ptype: 'ocean', phase: 2, away: 7200, milestone: 'hull', event: 'famine', persona: 'sport', perk: 'Letter of Marque', to: 'reb', foe: 'aur',
  target: 'Mule Freighter', friend: 'Arulon Star', lead: 'Veteran Corsair', why: 'outnumbered', sys: 'Velara', port: 'Velara Prime', from: 'Colonies', sides: 'us, the Federation and the Rim',
  a: 'a Federation Cutter', b: 'a Merchant Hauler', kills: 6, epithet: 'the Steady', gift: 'a lead', escapes: 2, helped: true };
const words = s => (s.match(/\S+/g) || []).length;
function bad(s) {
  if (typeof s !== 'string' || !s.trim()) return 'empty';
  if (/undefined|\bNaN\b|\[object|\bnull\b/.test(s)) return 'leaks a missing value';
  if (/[{}]/.test(s)) return 'unfilled token';
  if (/!!|\?\?| {2,}|\s[,;:]|\s\.(?!\.\. )/.test(s)) return 'punctuation';
  if (/—/.test(s) && !/—"/.test(s)) return 'em dash';
  return '';
}
// Returns a list of problems; empty means every template fills cleanly with nothing and with
// everything. Pass the data.js module (`import * as data`) to check coverage of its keys as well.
export function check(data) {
  const was = MEM_ON; MEM_ON = false;   // the checks draw thousands of lines: they must not fill the game's memory
  try { return checkAll(data); } finally { MEM_ON = was; }
}
// Which peoples own a filled line of `kind`: the people pools, the crowd's and the mean lines' people keys, a kind's people
// selectors, and the whole of a kind that belongs to one people. A line no people owns is anyone's.
function ownersOf(kind, text, c) {
  const out = new Set(), test = (t, sp) => { if (cap(fill(t, c)) === text) out.add(sp); };
  for (const sp of Object.keys(SPL[kind] || {})) SPL[kind][sp].forEach(t => test(t, sp));
  for (const role of Object.keys(CROWD)) { const k = CROWD[role][kind]; if (k && !Array.isArray(k)) for (const sp of Object.keys(k)) if (SPECIES[sp]) k[sp].forEach(t => test(t, sp)); }
  for (const src of [MEAN[kind], K[kind]]) if (src && !Array.isArray(src)) for (const sp of Object.keys(src)) if (SPECIES[sp]) src[sp].forEach(t => test(t, sp));
  if (KIND_SPECIES[kind] && K[kind]) allOf(K[kind]).forEach(t => test(t, KIND_SPECIES[kind]));
  return out;
}
// Face, name and words agree: a speaker of one people says only that people's lines or anyone's, a crowd speaker the sim
// gave a people is of that people, and a crowd speaker's name comes from their own people's pool.
function peopleIssues() {
  const out = [], kinds = [...new Set([...Object.keys(SPL), ...Object.keys(KIND_SPECIES), ...Object.keys(WHO).filter(k => CROWD_KINDS.test(k) || /^hail\./.test(k)), ...kinds_().filter(k => CROWD_KINDS.test(k))])].filter(k => K[k]);
  const ctxs = [{ gov: 'pir', tier: 1 }, { gov: 'pir', tier: 4 }, { gov: 'fed' }, { gov: 'Holds' }, { gov: 'none', mood: 'mean' }];
  for (const kind of kinds) for (const species of SPECIES_KEYS) for (let i = 0; i < 10; i++) {
    const base = { ...ctxs[i % ctxs.length], amount: 1200, ship: 'Mule Freighter', system: 'Velara', planet: 'Velara II', name: 'the Raider Skiff' }, c = derive(base);
    for (const ctx of [{ ...base, species, seed: `check:${kind}:${i}` }, { ...base, species, who: `crowd:pir.low:${i * 977 + 3}` }]) {
      const r = lineWithSpeaker(kind, ctx, rngFrom(hashS(kind + species + i))), sp = r.speaker; if (!r.text) continue;
      const own = ownersOf(kind, r.text, c), who = sp ? sp.species : species;
      if (own.size && !own.has(who)) out.push(`people: ${kind}: ${sp ? `${sp.name} (${who})` : `a ${who} ship`} was given a ${[...own].join('/')} line: ${r.text.slice(0, 60)}`);
      if (sp && sp.crowd && sp.species !== species) out.push(`people: ${kind}: asked for a ${species} speaker, got ${sp.name} (${sp.species})`);
      if (sp && sp.crowd && namePeople(sp.name) !== (sp.species || 'human')) out.push(`people: ${kind}: ${sp.name} is ${sp.species || 'human'}, but the name is ${namePeople(sp.name) || 'from no pool'}`);
      if (sp && sp.crowd && sp.portrait && speciesOfKey(sp.portrait) && speciesOfKey(sp.portrait) !== sp.species) out.push(`people: ${kind}: ${sp.name} (${sp.species}) has the face ${sp.portrait}`);
    }
  }
  for (const sp of SPECIES_KEYS) for (let i = 0; i < 40; i++) { const n = speciesName(sp, rngFrom(hashS(sp) + i), ['fed', 'reb', 'aur', 'none', 'pir'][i % 5]); if (bad(n)) out.push(`name ${sp}: ${bad(n)}: ${n}`); else if (namePeople(n) !== sp) out.push(`name ${sp}: "${n}" reads as ${namePeople(n)}`); }
  return [...new Set(out)];
}
const kinds_ = () => Object.keys(K);
function checkAll(data) {
  const out = [], rng = rngFrom(7);
  const test = (label, s, max) => { const b = bad(s); if (b) out.push(`${label}: ${b}: ${JSON.stringify(s).slice(0, 90)}`); else if (max && words(s) > max) out.push(`${label}: ${words(s)} words (max ${max})`); };
  for (const kind of kinds()) {
    const k = K[kind], all = allOf(k);
    if (EMPTY_OK.has(kind) && !all.length) { if (line(kind, {}, rng) !== '') out.push(`${kind}: should answer ''`); continue; }
    if (all.length < 3) out.push(`${kind}: only ${all.length} variants`);
    if (new Set(all).size !== all.length) out.push(`${kind}: duplicate variants`);
    if (!all.some(t => fillable(t, {}))) out.push(`${kind}: no variant works with an empty ctx`);
    for (const t of all) {
      test(`${kind} (full)`, fill(t, derive(FULL_CTX)), 80);
      if (fillable(t, {})) test(`${kind} (empty)`, fill(t, {}), 80);
      if (t.length > 330) out.push(`${kind}: template over 330 characters: ${t.slice(0, 50)}`);
    }
    test(`${kind} line(empty)`, line(kind, {}, rng)); test(`${kind} line(full)`, line(kind, FULL_CTX, rng));
    // each selector on its own, with nothing else known: its pool must still produce a line
    if (!Array.isArray(k)) for (const f of [].concat(k.by || [])) for (const key of Object.keys(k)) {
      if (key === 'by' || key === '_') continue;
      const lone = { [f]: key };
      if (!k[key].some(t => fillable(t, derive(lone)))) out.push(`${kind}.${key}: no variant works with only ${f} known`);
      test(`${kind}.${key} line`, line(kind, lone, rng));
    }
  }
  if (line('no.such.kind', {}, rng) !== '') out.push('unknown kind should return an empty string');
  // planets
  for (const type of Object.keys(P_LAND)) for (const gov of Object.keys(P_GOV)) for (const state of [null, ...Object.keys(P_STATE)]) {
    const s = describePlanet({ type, gov, tech: 1 + Math.floor(rng() * 6), pop: Math.floor(rng() * 80), capital: rng() < 0.1, state }, rng);
    test(`planet ${type}/${gov}/${state}`, s, 80);
  }
  test('planet (empty)', describePlanet({}, rng)); test('planet (uninhabited)', describePlanet({ type: 'ice', inhabited: false }, rng));
  for (const tab of [P_LAND, P_LIFE]) for (const type of Object.keys(P_LAND)) if (!tab[type]) out.push(`planet tables: no ${type}`);
  // stories
  STORY_ARCS.forEach((a, ai) => {
    if (a.acts.length !== 4) out.push(`${a.name}: ${a.acts.length} acts`);
    if (a.acts.map(x => x.kind === 'bounty').join() !== 'false,true,false,true') out.push(`${a.name}: wrong shape`);
    a.acts.forEach((s, i) => {
      for (const ctx of [{}, FULL_CTX]) {
        const t = storyText(ai, i, ctx), L = `${a.name} act ${i + 1}`;
        test(`${L} offer`, t.offer, 80); test(`${L} done`, t.done, 80); test(`${L} accept`, t.accept, 40); test(`${L} decline`, t.decline, 40); test(`${L} recap`, t.recap, 30); test(`${L} blurb`, t.blurb, 40);
        if (t.beats.length < 2) out.push(`${L}: ${t.beats.length} beats`); t.beats.forEach(b => test(`${L} beat`, b, 45));
        if (s.kind === 'bounty') { test(`${L} taunt`, t.taunt, 45); if (t.phases.length !== 3) out.push(`${L}: ${t.phases.length} phase lines`); t.phases.forEach(p => test(`${L} phase`, p, 40)); if (!s.boss) out.push(`${L}: bounty without a boss`); }
      }
    });
  });
  EPILOGUES.concat(CODAS).forEach((e, i) => test(`epilogue ${i + 1}`, e, 80));
  if (EPILOGUES.length < 12) out.push('fewer than 12 epilogues');
  // strings
  const shapes = { ...(data && data.STRINGS ? data.STRINGS : {}), ...STRINGS_EXTRA };
  for (const gov of Object.keys(STRING_TEXT)) {
    const s = STRING_TEXT[gov]; test(`${gov} intro`, s.intro, 45); test(`${gov} finale`, s.finale, 45);
    for (let step = 0; step < 4; step++) for (const branch of step < 2 ? [null] : ['a', 'b']) for (const telling of [0, 1]) for (const ctx of [{}, FULL_CTX]) {
      const t = stringText(gov, step, branch, telling, ctx), L = `string ${gov} ${step}${branch || ''} t${telling}`;
      if (!t.found) { out.push(`${L}: missing`); continue; }
      test(`${L} offer`, t.offer, 80); test(`${L} done`, t.done, 80); test(`${L} accept`, t.accept, 40); test(`${L} decline`, t.decline, 40);
      if (step === 2) { test(`${L} dilemma`, t.dilemma, 50); test(`${L} stakes`, t.stakes, 50); }
      const def = shapes[gov], alt = (data && data.STRING_ALT && data.STRING_ALT[gov]) || STRING_ALT_EXTRA[gov];
      if (def) { const o = def.steps[step].find(x => (x.id || x.need || null) === branch), want = telling ? (alt && alt[step] && alt[step][def.steps[step].indexOf(o)] || {}).title : o && o.title; if (want && want !== t.title) out.push(`${L}: title "${t.title}" does not match the data's "${want}"`); }
    }
  }
  for (const gov of Object.keys(STRINGS_EXTRA)) STRINGS_EXTRA[gov].steps.forEach((opts, i) => { if (!STRING_ALT_EXTRA[gov][i] || STRING_ALT_EXTRA[gov][i].length !== opts.length) out.push(`STRING_ALT_EXTRA.${gov}[${i}] does not match the shape of STRINGS_EXTRA`); });
  const st = stringText('nobody', 9, 'z', 3, {}); test('string fallback offer', st.offer); test('string fallback done', st.done);
  // names, cast, rival
  for (const gov of Object.keys(NAMES.people)) { test(`name ${gov}`, personName(gov, rng, true)); test(`ship ${gov}`, shipName(gov, rng)); test(`bar ${gov}`, barName(gov, rng)); }
  test('name (unknown gov)', personName('zzz', rng));
  const seen = new Set(); for (let i = 0; i < 400; i++) seen.add(rival(i * 7919 + 1).persona);
  if (seen.size < 5) out.push(`rival(): only ${seen.size} personas reachable`);
  for (const p of Object.keys(PERSONAS)) { if (!K['hail.duel'][p]) out.push(`hail.duel: no lines for ${p}`); for (const kd of ['reply.duel.decline', 'reply.duel.won', 'reply.duel.lost']) if (!K[kd][p]) out.push(`${kd}: no lines for ${p}`); }
  // blurbs, and coverage of data.js when it is passed in
  if (blurb('no_such_thing') !== '' || blurb(null) !== '') out.push('blurb() of an unknown id should be empty');
  if (data) {
    for (const k of Object.keys(data.SHIPS || {})) if (!blurb(k)) out.push(`blurb: no line for hull ${k}`);
    for (const k of Object.keys(data.OUTFITS || {})) if (!blurb(k)) out.push(`blurb: no line for outfit ${k}`);
    for (const k of Object.keys(data.REFITS || {})) if (!blurb('refit:' + k)) out.push(`blurb: no line for refit ${k}`);
    for (const c of data.COMMODITIES || []) if (!blurb('comm:' + c.id)) out.push(`blurb: no line for commodity ${c.id}`);
    for (const k of Object.keys(data.LEGACY || {})) if (!blurb('legacy:' + k)) out.push(`blurb: no line for legacy ${k}`);
    for (const k of Object.keys(data.EVENTS || {})) { if (!K['log.event'][k]) out.push(`log.event: no lines for ${k}`); if (!K['rumour.event'][k]) out.push(`rumour.event: no lines for ${k}`); if (!P_STATE[k]) out.push(`planet state: none for ${k}`); }
    for (const k of Object.keys(data.TRAITS || {})) { if (!K['rift.cross'][k]) out.push(`rift.cross: no lines for ${k}`); if (!K['log.arrive'][k]) out.push(`log.arrive: no lines for ${k}`); }
    for (const k of Object.keys(data.GOVS || {})) for (const kd of ['log.arrive', 'log.dock', 'bar.scene', 'bar.tender', 'system.card', 'log.rep.up', 'log.rep.down']) if (!K[kd][k]) out.push(`${kd}: no lines for ${k}`);
    (data.STORIES || []).forEach((a, i) => a.acts.forEach((s, j) => { const m = STORY_ARCS[i] && STORY_ARCS[i].acts[j]; if (!m || STORY_ARCS[i].name !== a.name || m.title !== s.title || m.kind !== s.kind || (m.boss || null) !== (s.boss || null) || (m.hull || null) !== (s.hull || null) || !!m.rush !== !!s.rush) out.push(`story ${a.name} act ${j + 1}: does not match data.js`); }));
    for (const a of STORY_ARCS) for (const s of a.acts) if (s.hull && data.NPC_LOADOUT && !data.NPC_LOADOUT[s.hull]) out.push(`story ${a.name}: boss hull ${s.hull} has no loadout`);
    for (const k of data.RIVAL_NAMES || []) if (bad(line('hail.duel', { rival: k, won: 1, lost: 1, meets: 3, persona: rival(k.length).persona }, rng))) out.push(`duel line for ${k}`);
  }
  // people and speakers
  for (const id of Object.keys(PEOPLE)) { const p = PEOPLE[id]; if (!p.name || !p.gov || !p.role) out.push(`PEOPLE.${id}: needs name, gov and role`); if (!p.portrait && !POOLS[p.pool] && !['crew'].includes(p.gov)) out.push(`PEOPLE.${id}: no portrait and no pool`); }
  for (const id of Object.keys(SAY)) { if (!PEOPLE[id]) out.push(`say(): unknown person ${id}`); for (const kind of Object.keys(SAY[id])) { if (!K[kind]) out.push(`say(${id}): unknown kind ${kind}`); for (const t of allOf(SAY[id][kind])) { test(`${id} ${kind}`, fill(t, derive(FULL_CTX)), 80); if (t.length > 330) out.push(`${id} ${kind}: template over 330 characters`); } } }
  for (const role of Object.keys(CROWD)) { if (!POOLS[role]) out.push(`crowd(): unknown role ${role}`); for (const kind of Object.keys(CROWD[role])) { if (!K[kind]) out.push(`crowd(${role}): unknown kind ${kind}`); for (const t of allOf(CROWD[role][kind])) test(`${role} ${kind}`, fill(t, derive(FULL_CTX)), 80); } }
  for (const kind of Object.keys(WHO)) { if (!K[kind]) out.push(`who(): unknown kind ${kind}`); const w = WHO[kind].who, ids = Array.isArray(w) ? w : Object.keys(w || {}).filter(x => x !== 'by').flatMap(x => w[x]); for (const id of ids) if (!PEOPLE[id]) out.push(`who(${kind}): unknown person ${id}`);
    for (let i = 0; i < 12; i++) { const r = lineWithSpeaker(kind, { ...FULL_CTX, seed: i, tier: 1 + (i % 5), gov: ['fed', 'reb', 'aur', 'none', 'pir'][i % 5], mood: ['defiant', 'frightened', 'bargaining', 'cocky'][i % 4] }, rng); test(`${kind} with a speaker`, r.text); } }
  for (const n of (data && data.RIVAL_NAMES) || []) if (!RIVALS[n]) out.push(`RIVALS: no persona for ${n}`);
  // the newer layers: every mean and history line fills cleanly and belongs to a kind and a person or role that exist
  for (const kind of Object.keys(MEAN)) { if (!K[kind]) out.push(`mean(): unknown kind ${kind}`); for (const t of allOf(MEAN[kind])) { test(`mean ${kind}`, fill(t, derive(FULL_CTX)), 80); if (fillable(t, {})) test(`mean ${kind} (empty)`, fill(t, {}), 80); } }
  for (const id of Object.keys(MET)) { if (!PEOPLE[id] && !POOLS[id] && id !== 'rival') out.push(`met(): unknown person or role ${id}`); for (const kind of Object.keys(MET[id])) { if (!K[kind]) out.push(`met(${id}): unknown kind ${kind}`);
    for (const key of Object.keys(MET[id][kind])) { if (!['first', 'second', 'old', 'paid', 'fought', 'fled', 'beaten', 'spared', 'helped', 'won'].includes(key)) out.push(`met(${id}, ${kind}): unknown key ${key}`); for (const t of MET[id][kind][key]) { test(`met ${id} ${kind}`, fill(t, derive(FULL_CTX)), 80); if (fillable(t, {})) test(`met ${id} ${kind} (empty)`, fill(t, {}), 80); } } } }
  for (const kind of Object.keys(SPL)) { if (!K[kind]) out.push(`spl(): unknown kind ${kind}`); for (const sp of Object.keys(SPL[kind])) { if (new Set(SPL[kind][sp]).size !== SPL[kind][sp].length) out.push(`spl(${kind}, ${sp}): duplicate lines`);
    for (const t of SPL[kind][sp]) { test(`${sp} ${kind}`, fill(t, derive(FULL_CTX)), 80); if (fillable(t, {})) test(`${sp} ${kind} (empty)`, fill(t, {}), 80); if (allOf(K[kind]).includes(t)) out.push(`spl(${kind}, ${sp}): also in the shared pool: ${t.slice(0, 50)}`); } } }
  out.push(...peopleIssues());
  for (const id of Object.keys(PEOPLE)) if (!SPECIES[PEOPLE[id].species]) out.push(`PEOPLE.${id}: no species`);
  for (const x of speciesIssues()) out.push(`species: ${x.who} is ${SPECIES[x.species].adj}, but "${x.word}" in: ${x.text.slice(0, 70)}`);
  for (const x of taglines()) out.push(`tagline: ${x.kind} should state a fact, not a theme: ${x.text.slice(0, 70)}`);
  // the banned shapes (docs/CAST.md): counted over every string, and capped
  { const t = tics();
    if (t.contractionPirReb < TIC_CAPS.contractionMin) out.push(`tics: contractions in ${Math.round(100 * t.contractionPirReb)}% of pirate and Colonial speech (want ${100 * TIC_CAPS.contractionMin}% or more)`);
    if (t.kicker >= TIC_CAPS.kickerMax) out.push(`tics: ${(100 * t.kicker).toFixed(1)}% of lines end on a short kicker sentence (cap ${100 * TIC_CAPS.kickerMax}%)`);
    if (t.nobody >= TIC_CAPS.nobodyMax) out.push(`tics: "nobody" ${t.nobody} times (cap ${TIC_CAPS.nobodyMax})`);
    if (t.semicolonSpeech > TIC_CAPS.semicolonSpeechMax) out.push(`tics: ${t.semicolonSpeech} semicolons in speech`);
    if (t.addressFirst >= TIC_CAPS.addressFirstMax) out.push(`tics: ${(100 * t.addressFirst).toFixed(1)}% of speech opens with a form of address (cap ${100 * TIC_CAPS.addressFirstMax}%)`); }
  return out;
}
// ------------------------------------------------------------------------------------------- tics
// Every string in the file with what is known about it: [{ text, kind, who, role, gov }].
const KIND_GOV = { 'hail.tribute': 'pir', 'reply.tribute.pay': 'pir', 'reply.tribute.fight': 'pir', 'call.loot': 'pir', 'call.feign': 'pir', 'combat.panic': 'pir' };
export function strings() {
  const out = [], add = (text, kind, extra) => { if (typeof text === 'string' && text) out.push({ text, kind, ...(extra || {}) }); };
  for (const kind of kinds()) for (const x of everyOf(kind)) add(x.t, kind, { who: x.who, role: x.role, gov: x.gov || KIND_GOV[kind], species: x.species, mean: x.mean, met: x.met });
  for (const [n, t] of [['planet.land', P_LAND], ['planet.life', P_LIFE], ['planet.pop', P_POP], ['planet.tech', P_TECH], ['planet.state', P_STATE]]) Object.values(t).forEach(a => a.forEach(x => add(x, n)));
  for (const t of [P_GOV, P_CAPITAL]) for (const g of Object.keys(t)) t[g].forEach(x => add(x, 'planet.gov'));
  P_EMPTY.forEach(x => add(x, 'planet.empty'));
  for (const t of [BLURBS, REFIT_BLURB, COMM_BLURB, LEGACY_BLURB]) Object.values(t).forEach(x => add(x, 'blurb'));
  for (const t of [TURRET_BLURB, MODULE_BLURB]) Object.values(t).forEach(a => a.forEach(x => add(x, 'blurb')));
  for (const a of STORY_ARCS) for (const x of a.acts) { for (const f of ['blurb', 'offer', 'accept', 'decline', 'done', 'recap', 'taunt']) add(x[f], 'story.' + f); (x.beats || []).forEach(b => add(b, 'story.beat')); (x.phases || []).forEach(b => add(b, 'story.phase')); }
  EPILOGUES.concat(CODAS).forEach(x => add(x, 'epilogue'));
  for (const gov of Object.keys(STRING_TEXT)) { const g = STRING_TEXT[gov]; add(g.intro, 'string.intro', { gov }); add(g.finale, 'string.finale', { gov }); g.dilemma.forEach(d => [d.text, d.a, d.b].forEach(x => add(x, 'string.dilemma', { gov })));
    for (const st of g.steps) for (const pair of Object.values(st)) for (const e of pair) for (const f of ['offer', 'accept', 'decline', 'done']) add(e[f], 'string.' + f, { gov }); }
  return out;
}
const CONTRACTION = /\b\w+n't\b|\b\w+'(re|ve|ll|m|d)\b|\b(it|that|there|here|what|who|he|she|let|where|how|one|somebody|everything|name|hold|tab|fuel|toll|drive|comm|lane|shields?|hull|reactor|captain|militia|cargo|fine|price|stake|crew|scanner)'s\b/i;
const STIFF = /\b(do not|does not|did not|it is|we are|cannot|I am|you are|will not|is not|are not|I have|we have|would not|could not|was not|they are|that is|there is)\b/i;
const ADDRESS = /^[^"]*"(Captain|Cap|Friend|Stranger|Boss|Chief|Love|Pet|Neighbour|Cousin|Pilot|Skipper|Citizen|Master|Outsider|Customer|Kid|Mate|Pal|Sunshine|Visitor|Good captain|My dear|You there)[.,!?]|^(Captain|Cap|Friend|Stranger|Boss|Chief|Pet|Pilot|Kid|Mate|Pal|Visitor|Outsider)[.,!?]/;
const BARE_SPEECH = /^(call\.|hail\.duel\.stake$|story\.(taunt|phase)$)/;
const sentences = s => s.replace(/["“”]/g, '').replace(/\.\.\./g, '…').split(/(?<=[.?!])\s+/).filter(x => x.trim());
// A kicker: two or more sentences, nine or more words, the last sentence four words or fewer. A closing price ("{amount}.") is not one.
const isKicker = s => { const a = sentences(s), last = a[a.length - 1] || ''; return a.length >= 2 && words(s) >= 9 && words(last) <= 4 && !/\{[a-zA-Z]+/.test(last); };
// Words a body does not have. A line by, or a sentence about, someone of that people must not use them.
const NOT_HUMAN = /\b(beard|moustache|haircut|eyebrows?|blush\w*|freckle[sd]?|stubble|shaved|hair)\b/i;
const SPECIES_WORDS = {
  insect: /\b(lips?|teeth|tooth|nose|sweat\w*|skin)\b/i, jelly: /\b(lips?|teeth|tooth|nose|feet|foot|boots?|socks?|legs?|sweat\w*|fingers?|knuckles?|sits|sat|sitting)\b/i,
  avian: /\b(lips?|teeth|tooth|nose|sweat\w*)\b/i, crust: /\b(lips?|teeth|tooth|nose|sweat\w*|skin|fingers?)\b/i, lizard: /\b(sweat\w*|fur)\b/i, raptor: /\b(lips?|sweat\w*)\b/i,
};
// Every place a line contradicts its speaker's species: [{ who, species, word, text }].
export function speciesIssues(list) {
  const out = [], aliens = Object.keys(PEOPLE).filter(id => speciesOf(id) !== 'human' && PEOPLE[id].role !== 'nemesis');
  const test = (text, sp, who) => { for (const re of [NOT_HUMAN, SPECIES_WORDS[sp]]) { const m = re && re.exec(text); if (m) out.push({ who, species: sp, word: m[0], text }); } };
  for (const x of list || strings()) {
    const sp = x.who ? speciesOf(x.who) : x.species;
    if (sp && sp !== 'human') { test(x.who && !/^[^"]*"/.test(x.text) ? x.text : (x.text.match(/"[^"]*"/g) || [x.text]).join(' '), sp, x.who || x.role || 'crowd'); continue; }
    for (const id of aliens) { const name = PEOPLE[id].full || PEOPLE[id].name; if (!x.text.includes(name) && !x.text.includes(PEOPLE[id].name)) continue;
      for (const s of sentences(x.text)) if (s.includes(PEOPLE[id].name) || s.includes(name)) test(s, speciesOf(id), id); }
  }
  return out;
}
// Text the UI shows as decoration (a banner's subtitle, a system's title card, the crossing): facts only.
// No taglines or mottos. A line there may not use the vocabulary of one, and must be short.
const EMPTY_OK = new Set(['epigraph']);
const UI_KINDS = ['banner', 'system.card', 'rift.open', 'rift.cross', 'welcome.back', 'epigraph'];
const TAGLINE = /\b(what you carry|always|never|everything|somewhere|will wait|the way beyond|door|destiny|fate|a new sky|only the|there is always|nobody|no one ever)\b/i;
export function taglines(list) { return (list || strings()).filter(x => UI_KINDS.includes(x.kind) && (TAGLINE.test(x.text) || (x.kind === 'system.card' && x.text.length > 60) || (x.kind === 'banner' && x.text.length > 90))); }
// The banned shapes, counted. `caps` are what check() enforces.
export const TIC_CAPS = { contractionMin: 0.6, kickerMax: 0.08, nobodyMax: 15, semicolonSpeechMax: 0, addressFirstMax: 0.10 };
export function tics(list) {
  const all = list || strings(), n = all.length, isSpeech = x => /"/.test(x.text) || BARE_SPEECH.test(x.kind || '');
  const speech = all.filter(isSpeech), spoken = x => (/"/.test(x.text) ? (x.text.match(/"[^"]*"/g) || []).join(' ') : x.text);
  const plain = speech.filter(x => (x.gov === 'pir' || x.gov === 'reb') && words(spoken(x)) >= 6);
  const share = (a, d) => (d ? Math.round(1000 * a / d) / 1000 : 0);
  return { strings: n, speech: speech.length, words: all.reduce((w, x) => w + words(x.text), 0),
    contraction: share(all.filter(x => CONTRACTION.test(x.text)).length, n), contractionSpeech: share(speech.filter(x => CONTRACTION.test(spoken(x))).length, speech.length),
    contractionPirReb: share(plain.filter(x => CONTRACTION.test(spoken(x))).length, plain.length), pirRebLines: plain.length,
    stiff: share(all.filter(x => STIFF.test(x.text)).length, n), kicker: share(all.filter(x => isKicker(x.text)).length, n),
    nobody: all.filter(x => /\bnobody\b/i.test(x.text)).length, semicolons: all.filter(x => x.text.includes(';')).length,
    semicolonSpeech: speech.filter(x => /;/.test(spoken(x))).length, addressFirst: share(speech.filter(x => ADDRESS.test(x.text)).length, speech.length),
    lowryImber: all.filter(x => /\b(Lowry|Imber)\b/.test(x.text)).length };
}
// Counts, for reports: kinds, templates, lines and words across everything in this file, who speaks, and the tics.
export function stats() {
  const all = strings(), inK = all.filter(x => K[x.kind]), by = {};
  for (const x of all) { const r = x.who ? 'named' : x.role ? 'crowd' : K[x.kind] ? 'shared' : x.kind.split('.')[0]; by[r] = by[r] || { lines: 0, words: 0 }; by[r].lines++; by[r].words += words(x.text); }
  return { kinds: kinds().length, variants: inK.length, otherLines: all.length - inK.length, lines: all.length, words: all.reduce((w, x) => w + words(x.text), 0),
    people: Object.keys(PEOPLE).length, speakers: Object.keys(SAY).length, by, tics: tics(all),
    species: Object.fromEntries(Object.keys(SPECIES).map(k => [k, { people: Object.values(PEOPLE).filter(p => p.species === k).length, lines: all.filter(x => (x.who ? speciesOf(x.who) : x.species || null) === k).length }])),
    taglines: taglines(all).length, mean: all.filter(x => x.mean).length, met: all.filter(x => x.met).length, speciesIssues: speciesIssues(all).length,
    peoples: Object.fromEntries(SPECIES_KEYS.map(sp => [sp, Object.fromEntries(Object.keys(SPL).filter(k => SPL[k][sp]).map(k => [k, SPL[k][sp].length]))])),
    names: Object.fromEntries(Object.keys(NAMES.peoples).map(sp => { const p = NAMES.peoples[sp]; return [sp, p.first.length * (p.last || [1]).length * (p.mark || [1]).length]; })), memory: memory() };
}
