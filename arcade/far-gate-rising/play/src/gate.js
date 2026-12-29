// The Far Gate, in words: the lines of the crossing scene, the ending of the Reach left behind, and the first
// words on the far side. Everything here reads the record the sim keeps at the Gate (S.crossing, see
// crossingRecord / crossingDone in sim.js) and returns plain strings. Teller speaks; it counts everything and
// says so (docs/STORY_V2.md). The story stays as written: going up, a capital drive burns itself out holding the
// Gate open for one forty-ton launch, so the flagship stays in the throat and the captain arrives in the launch.
import { SHIPS } from './data.js';
import { fmt } from './sim.js';

const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n, w) => `${n <= 10 ? words[n] : fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

// "the Bill of Lading", or "the Aegis Cruiser" when she was never named
export function flagName(rec) {
  const n = (rec && rec.flagName) || (rec && SHIPS[rec.flagship] ? SHIPS[rec.flagship].name : 'flagship');
  return /^the /i.test(n) ? n : 'the ' + n;
}
// The people to name: those we spoke with most this Reach, nations' people before pirates.
function names(rec, n = 2) {
  const m = (rec.met || []).slice().sort((a, b) => (a.gov === 'pir') - (b.gov === 'pir'));
  return m.slice(0, n).map(p => p.name);
}
// A trait in one plain clause: "Open war: the Federation and the Free Colonies are at war"
function traitClause(t) {
  const d = String(t.desc || '').split(/[:.]/)[0].trim();
  return d ? `${t.name}: ${d.charAt(0).toLowerCase()}${d.slice(1)}` : t.name;
}

// Lines spoken over the crossing scene, keyed by when (seconds into the scene). The renderer draws them.
export function sceneLines(rec) {
  const ship = flagName(rec), days = rec.days;
  return [
    { t0: 2.4, t1: 6.6, who: 'Teller', text: `${cap(ship)} is in the throat. Her drive will hold it open for the launch.` },
    { t0: 6.8, t1: 9.4, who: 'Teller', text: 'Registry moved across. Launch away.' },
    { t0: 10.2, t1: 13.6, who: 'Teller', text: days ? `I have the whole log. ${plural(days, 'day')}.` : 'I have the whole log.' },
    { t0: 14.4, t1: 18.8, who: 'Teller', text: `${cap(ship)} held the Gate until her drive went. I've logged the time.` },
  ];
}

// The ending of the Reach left behind: one page, in Teller's voice.
export function endingText(rec) {
  if (!rec) return '';
  const out = [], ship = flagName(rec), home = rec.home || 'home', who = names(rec), r = rec.rear;
  out.push(`${rec.days ? `${plural(rec.days, 'day')} in ${rec.from}.` : `Our time in ${rec.from}.`} ${fmt(rec.earned)} credits through the books, ${count(rec.kills, 'ship')} that did not get past us, ${rec.visited} of ${rec.systems} systems on the chart.`);
  if (r) {
    if (r.state === 'free') out.push(`We left it free. ${r.broken ? `${cap(count(r.broken, 'Notice'))} broken` : 'No world cleared while we were there'}${r.cleared ? `, and ${count(r.cleared, 'world')} gone dark` : ''}.`);
    else out.push(`We left it held. ${r.cleared ? `${cap(count(r.cleared, 'world'))} went dark while we were there.` : 'The white hulls are still on the pads.'}`);
    if (r.keys === 'militia') out.push(`The militia have the keys to ${home}.`);
    else if (r.keys === 'bank') out.push(`The bank has the keys to ${home}.`);
    else out.push(`${home} is locked, and the keys are in the launch.`);
  } else if (rec.hangar && rec.hangar.length) out.push(`${plural(rec.hangar.length, 'ship')} stay in the hangar at ${home}.`);
  if (who.length) out.push(`${who.length > 1 ? `${who[0]} and ${who[1]} will` : `${who[0]} will`} hear we went up. ${r && r.state === 'held' ? 'I do not know yet what it costs them.' : 'Someone will tell them how.'}`);
  out.push(`${cap(ship)} is still in the throat. Her drive burnt out holding it open, and nobody can move her now. I moved the registry across before she went cold.`);
  return out.join(' ');
}

// The first words on the far side: Day 1, the Reach in plain words, and what came through.
export function arrivalText(rec) {
  if (!rec) return '';
  const t = (rec.traits || [])[0], extra = (rec.kept || []).filter(k => k.kind === 'turret' || k.kind === 'ship').map(k => k.escort ? `${k.label} flying with us` : k.kind === 'ship' ? `${k.label} in the hangar` : `the ${k.label}`);
  return `Day 1 in ${rec.to}.${t ? ` ${traitClause(t)}.` : ''} We have the launch${extra.length ? ', ' + extra.join(', ') : ''}, and ${fmt(rec.purse)} credits. The chart is empty.`;
}
