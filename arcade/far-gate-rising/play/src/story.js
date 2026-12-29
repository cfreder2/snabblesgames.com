// Far Gate Rising — the story (v2): docs/STORY_V2.md. The first slice: chapter one, beats 1.1 to 1.9.
// Pure logic, no DOM; runs in Node. It never imports sim.js (the sim imports this, and hands over what it
// needs once, through bind()). State lives on the save under S.story2 = { v, W, R }:
//   W  the world state of the design's section 4. It outlives a Gate crossing.
//   R  this Reach's part of the tale (the Notice, the lift, the cards in hand). Reset at a crossing.
// Scenes open through what the sim already has: a hail (kind 'tale'), a decision that holds the ship in port
// (S.decision, kind 'tale'), the rival's contest, missions, S.events, S.control. Nothing here draws anything:
// it emits fx (listed at FX below) and answers state(S) for the interface.
import { SHIPS, PLAYER_SHIPS, EVENTS, WORLD, COMBAT, SYSTEM_RADIUS, GOVS, GOV_FLEET } from './data.js';
import * as LORE from './lore.js';
import { hashStr, mulberry } from './galaxy.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
let A = null; // the sim's insides (bind)

// fx this module emits (S.fx): every one carries `type` and these fields.
//   storyBeat    { id, speaker, text }                 a scene line was spoken (speaker: { id, name, portrait, gov, role, species })
//   slip         { n, label }                          customs copied the watch log: slip label 'LO-4471/n'
//   gateArrivals { sys, ships, x, y, first }           ships came down the Far Gate at the edge system (ships: entities, [] if we are elsewhere)
//   notice       { world, planet, sys, until, n }      a Notice was served
//   noticeDay    { world, planet, days }               a Notice day passed (days left; 0 on the day)
//   noticeLifted { world, planet, lifted, n }          people lifted off a served world
//   noticeBroken { world, planet, sys }                the white hull was destroyed: NOTICE BROKEN
//   cleared      { world, planet, sys }                the world was cleared: its lights go out
//   ownerHull    { e, x, y, sys }                      the white hull is on screen (e.owner === true)
//   (second slice) notice / noticeDay / noticeBroken / cleared also carry `pad: true` when the Notice is on the home pad, not a world
//   revolt       { systems }                           the Colonies voted: these border systems are now Held: Federation
//   stripe       { on }                                the flagship wears (or loses) the white stripe
//   noticeWithdrawn { world, planet, pad }             a Notice was taken back (the stripe)
//   homeLost     { from, to, toName, lost }            the home pad was cleared: home moved, `lost` = names of the ships that were in the hangar
//   picket       { sys, who, speaker }                 somebody is sitting on the Far Gate (who: 'bale' | 'harrow' | 'nox')
//   picketEnd    { who, how }                          the picket is gone (how: 'fought' | 'paid')
//   launchReady  { carry, keys }                       the launch card is answered: call act.ascend again
//   fleetReport  { id, name, kind: 'lift', result: 'sent' | 'recalled' | 'run', lifted, earned }   a hangar ship on the lift (the sim's own fx type)
//   (the day, staged: 1.9)
//   dayEve       { world, planet, sys, left }          the Notice's last day has begun: show its countdown (state.day.countdown)
//   militia      { world, sys, boats, of }             a militia boat has formed up over the world (boats so far, of how many)
//   gateFlare    { sys, x, y }                         the Far Gate's ring flares: a white hull has come down it
//   ownerCross   { world, planet, sys, from, eta }     the white hull is crossing to the world at an even speed (state.day.hull follows it)
//   dayPhase     { phase, world, planet, sys, left, hp }  the scene moved on: 'in' | 'clear' (the answer), then going in 'crossing' (it ignores us),
//                                                      'answering' (we hurt it: it fights), 'breaking' (broken, it makes for the pad); standing clear 'pike' (he goes in alone)
//   dayOutcome   { outcome, world, planet, sys, stars, lifted, n, mark }   outcome 'won' | 'lost' | 'clear'; stars paid; mark as in markEarned
//   markEarned   { id, branch, node, reason, label, ch, gal, t }           a Captain's Book Mark (W.marks keeps it until the Book honours it)
//   aftermath    { outcome, speaker, text, log }       the people's word on the day, on a card a little after (beat '1.9a')
export const FX = ['storyBeat', 'slip', 'gateArrivals', 'notice', 'noticeDay', 'noticeLifted', 'noticeBroken', 'cleared', 'ownerHull', 'revolt', 'stripe', 'noticeWithdrawn', 'homeLost', 'picket', 'picketEnd', 'launchReady', 'chartRinged',
  'dayEve', 'militia', 'gateFlare', 'ownerCross', 'dayPhase', 'dayOutcome', 'markEarned', 'aftermath', 'regulation', 'heldAsk', 'heldPlan', 'rumour'];
//   heldAsk      { world, planet, sys, speaker, left }  (chapter two) a held world's last day: its card is open (beat 'R5h')
//   heldPlan     { world, planet, plan }               the answer: 'warn' | 'lift' | 'stand' | 'leave'
//   rumour       { word, planet, text, arrival? }      the captain's name ran ahead of her (word: 'known' | 'famed' | 'legend'), said once a Reach a step
//   chartRinged  { systems }                           (chapter two, on arrival) the systems ringed white on the chart: state only so far
//   homeMoved    { planet, sys, name, fee: 0, by }     the sim's own fx type: the story moved the home (by: 'militia' under a pad Notice; a loyalty in 2.1)

export const TUNE = {
  file: 'LO-4471',
  noticeCarry: 85 * 60, noticeLeave: 100 * 60, // chapter minute the Notice is served: the rolls carried, or left for Crane
  noticeLen: 90 * 60, noticeDay: 600,          // "nine days": ninety minutes at 1x, ten minutes a day
  dayWindow: 480,                              // "it's eight minutes out": the white hull's crossing from the Far Gate to the pad, at its even speed
  eveLen: 600, militiaBoats: 4,                // the Notice's last day (a countdown on screen) while Pike's militia forms up over the world, one boat at a time
  crossFrom: 3000,                             // where the white hull comes into the world's system: this far from the pad, on the Gate's side
  breakAt: 0.4, breakK: 1.6, breakRun: 0.35, breakMin: 50, answerMax: 240, // going in: below this much hull it breaks off for the pad, at breakRun of the flagship's speed (never slower than breakK of its crossing); it answers for this long at most
  dayGuns: 6,                                  // its guns come heavy (its fire rate, e.rage, is then paced down to fit: at the sim's light guns even the fastest rate could not hurt a Bulwark)
  dayMil: 1,                                   // the militia's guns count this much in sizing it (they are not its quarry: it answers the flagship, so they fire freely)
  dayGrind: 240,                               // and however little she hurts it, in reach of its guns she is worn down in about this many seconds
  dayStand: 0.3,                               // going in, Teller does not run from the white hull until the hull is under this
  pikeIn: 45,                                  // standing clear: Pike goes at it alone this long before it reaches the pad
  afterDelay: 30, afterSpace: 150,             // the aftermath card: this long after the day, at the next port (or as a hail, this long after that)
  dayStarsIn: 4, dayStarsMax: 6, clearFed: 10, // (R5-4: courage pays) going in and winning pays 4 Legacy Stars and one more per third of the people lifted, at most 6; going in and
                                               // losing having fought pays as much as standing clear (TUNE.stars), and having never fired or never got there, one fewer;
                                               // standing clear pays TUNE.stars and the Federation's thanks (clearFed standing): the agreement kept
  truce: 240, truceLater: 90,                  // the squadron holds fire while Prynne inspects; and for a moment on later runs
  cool: 180,                                   // seconds between story cards
  arrivalsAt: 25 * 60, arrivalsAbsent: 45 * 60, arrivalsEvery: [900, 1500], arrivalsLife: 480,
  rollsAt: 55 * 60, offersAt: 75 * 60,         // a beat whose hull has not come opens anyway at the next dock after this
  slipEvery: 600,                              // a Federation pad copies the log this often at most (half that under Colonial papers)
  ownerSize: 0.8,                              // the white hull against the flagship and her escorts (the pad's; the day's own is sized below)
  dayLast: 45, dayQ: [0.8, 2.0], dayFloor: 0.6, breakShield: 0.5, // the day's white hull, sized to the flagship (and her escorts): her guns take about dayLast s to burn through it (and it is never less
                                               // than dayFloor of her own hull and shield), its guns keep step with its wounds (dayPace, dayQ); it raises half its shield again when it breaks for the pad
  purseSecs: 60, rollsPay: 6000, rollsSecs: 120, advanceK: 1.5, advanceShare: 0.15,
  farePay: 4, storesPay: 1.5, kitLift: 0.11, fareLift: 0.04, storesLift: 0.01, liftRun: 420, liftShipK: 0.5, // (a hangar ship on the lift makes a run every liftRun seconds, worth liftShipK of the flagship's)
  anyPort: 600, anyHail: 300,                  // a bar beat (1.10, 1.11) not met at a bar opens at any port this long after any bar would have done, and as a hail this long after that
  voteAfter: 600, stripeAfter: 1200, picketAfter: 1200, anyBar: 600, // 1.10 this long after the day, 1.11 after 1.10, the picket after 1.11; and this much longer before any bar will do
  padAfter: 600, padLen: 60 * 60, padSize: 0.6, // the Notice on an opened hangar: when, how long, and the white hull's size with the militia over the pad
  picketSize: 0.9, picketEase: 0.85, tollSecs: 240, tollShare: 0.25, revoltCost: 0.5,
  wordRep: 20,                                 // one step of a nation's word is this much standing in the Reach
  heldNotices: 4, heldFirst: 45 * 60, heldStep: 35 * 60, // chapter two: Notices running on this many held worlds at once, the first out this long after arrival, the next each a step after the last
  heldWarn: 600, heldWarnLift: 0.15, heldLift: 0.3, standWindow: 360, // its last day (the card), the share that word ahead gets off, the share the lift takes off, and how long a stand at the day has to win
  regFine: 150,                                // chapter two (2.2): the fine that reopens one port closed by regulation, in seconds of stage income
  stars: 3,                                    // Legacy Stars for standing clear on the day (what the old story paid for the chapter, whichever way the day went)
};
// The Captain's Book hooks the day earns (docs/PROGRESSION.md 3.5). The story records them in W.marks and says so with fx markEarned;
// the Book (the sim's) credits each one once and sets `honoured: true` on the record.
// Named from the road actually taken (R4-18): going in, Kit's boats only if someone flew in front of them, else Pike's militia;
// standing clear, by the first loyalty (M2): the Office's endorsement, the bank's ledger, the Colonies' papers, or a plain ledger.
export const MARKS = {
  stood: { branch: 'command', node: 'kitsBoats', reason: 'Stood on the day', label: 'Kit Sorrel\'s boats' },
  militia: { branch: 'command', node: 'pikesMilitia', reason: 'Stood on the day', label: 'Reeve Pike\'s militia' },
  ledger: { branch: 'trader', node: 'officeEndorsement', reason: 'Kept the ledger', label: 'Office endorsement' },
  bank: { branch: 'trader', node: 'banksLedger', reason: 'Kept the ledger', label: 'Hythe\'s ledger' },
  papers: { branch: 'trader', node: 'farmPapers', reason: 'Kept clear', label: 'Colonial papers' },
  plain: { branch: 'trader', node: 'cleanLedger', reason: 'Kept the ledger', label: 'A clean ledger' },
};
export function dayMark(S, outcome) {
  const m = S.story2 ? S.story2.W.m : {};
  if (outcome !== 'clear') return m.M3 === 'kit' ? 'stood' : 'militia';
  return m.M2 === 'endorse' ? 'ledger' : m.M2 === 'advance' ? 'bank' : m.M2 === 'papers' ? 'papers' : 'plain';
}
// a or an before a hull or a nation's name; and "the" before a ship's name, unless the name carries its own ("Elaros the Jackal")
export const an = w => { const s = String(w || '').trim(); return `${/^(?:[aeiou]|hon|hour|heir)/i.test(s) && !/^(?:uni|use|usu|eu|one|once)/i.test(s) ? 'an' : 'a'} ${s}`; };
export const theName = (name, cap = false) => { const s = String(name || '').trim(); return /^the\s/i.test(s) || /\sthe\s/i.test(s) ? s : `${cap ? 'The' : 'the'} ${s}`; };

// ---------------------------------------------------------------- people
const NAMES = { teller: 'Teller', prynne: 'Inspector Prynne', penhale: 'Captain Penhale', thatcher: 'Gus Thatcher', reyk: 'Captain Tomas Reyk', lowry: 'Lowry', dunmore: 'Dunmore', sorn: 'Corvin Sorn',
  orme: 'Sub-Registrar Orme', fallow: 'Speaker Fallow', hythe: 'Underwriter Hythe', stile: 'Tam Stile', bale: 'Commander Bale', kit: 'Kit Sorrel', crane: 'Factor Crane', pike: 'Reeve Pike', imber: 'Imber', pax: 'Pax Rook', hobbs: 'Ma Hobbs', harrow: 'Captain Harrow', pip: 'Pip', nox: 'Grandmother Nox', kesclerk: 'A Kessin harbour clerk' };
const PID = { reyk: 'rival_friend', nox: 'gnox' };
export function who(key) {
  const id = PID[key] || key, p = LORE.PEOPLE && LORE.PEOPLE[id];
  if (!p) return { id, name: NAMES[key] || key, gov: 'crew', role: key === 'teller' ? 'autopilot' : null, portrait: null, species: null };
  let species = null; try { species = LORE.speciesOf(id); } catch (err) { /* a tag only */ }
  return { id, name: NAMES[key] || p.name, gov: p.gov, role: p.role, portrait: LORE.portraitFor(id), species };
}

// ---------------------------------------------------------------- the scenes of chapter one (final-draft text: docs/STORY_V2.md 3a)
// Braces are filled by fill(). Prynne's "neighbour" and his bootlace each appear once in the chapter (1.1), by the coordinator's note.
export const TEXT = {
  '1.1': { prynne: 'Prynne, Customs. Well. Cut your drive, neighbour, I\'m green from the jump. I don\'t need the hold. I need the watch log off your autopilot, it\'s a licence thing. One moment, my lace. There. New registry, is it? You\'ll see me again, I\'ve just been moved to this lane.',
    teller: 'He copied my watch log and didn\'t scan the hold. Copying is in my certification. I can\'t refuse it, and I\'m reporting it so you know it happened.' },
  '1.2': { penhale: 'Meridian Dawn, Penhale, master. I\'ve four hundred aboard and the cutter says we wait for a ruling. Lane law gives a ship in want the right to buy, so I\'m buying. Food, water, whatever\'s in that hold. Port price and a bit over. They came down the Gate with what they stood in.',
    thatcher: 'Er. Hm. Gus Thatcher, Borrowed Mule. Strictly speaking I\'m dry. I came down on the last of it. Don\'t ask me what they are, they don\'t answer a hail. They put a paper on our pad with a date on it, and on the date they came. Half a tank would do.' },
  '1.3': { reyk: 'Visitor! Tomas Reyk. You\'re the new registry, I was told there was one. Thing is, I\'ve a boat at home with a payment due and somebody\'s put up a purse for a race to {planet}. First pad down takes it. Your mate\'s Lowry, isn\'t she? Say hello for me. Guns stay cold.',
    lowry: 'I\'ve never met him, Cap. I mean, I\'d remember the jumper.' },
  '1.4': { dunmore: 'Corner table\'s buying port registers. Who lives where, how many to a house. Pays double carriage. That was free. I\'m in a good mood, the bees swarmed.',
    sorn: 'Sorn. I act for a claimant. This box goes to the Lane Office at {capital}. Parish rolls for {noticeWorld}: names, households, how many to a roof. {pay}. It\'s too much and I won\'t haggle, I\'ve a list to get through.',
    orme: 'Rolls for {noticeWorld}? Oh. Oh, good, that completes the Schedule for this quarter. Sign there. And there. I shouldn\'t hum, sorry.' },
  '1.5': { fallow: 'Now. What do you fly and who owns it? I ask everybody. The outer farms want seed and pump parts, and lately they want a ship that\'ll take people off a pad without asking the cutter first. Colonial papers. Our price at our pads. The Federation will look harder at you after. That\'s the cost.',
    orme: 'The Office can endorse your licence. Customs wave you through, and you\'d be eligible for Schedule work, which pays on the day. I\'d need your watch log kept in good order. It is in good order. I\'ve, er, seen it.',
    hythe: 'Kid. You want a bigger hull, I can see it from here. We\'ll advance you the price of any one in this yard, today. Fifteen in the hundred of what you earn till it\'s cleared. No flag. Don\'t rush me. Yes.' },
  '1.6': { banner: '{noticeWorld} has been served a Notice.',
    stile: 'Deputy clerk, {noticeWorld}. We\'ve had a notice put on the pad. I\'ll read it. \'By prior title this ground is to be cleared.\' Then a date, nine days. Then our names. One, two, the whole roll, in a hand I can read. The council\'s gone down the shelter. Is anyone on this channel senior?',
    teller: 'The roll in that notice is the one we carried to {capital}. Same count, {n}.',
    bale: 'Bale, Third Squadron. This system\'s held for an orderly clearance. Nothing lifts without a Schedule number. I don\'t write the orders. Go round.' },
  '1.7': { kit: 'Cap! Kit Sorrel, Net Thirty, the purple one. I\'ve eleven boats that\'ll go into {noticeWorld} and bring people out, and not a gun worth the name on any of them. The cutters\'ll turn us at the jump point. They won\'t fire on a crowd if somebody\'s in front who fires back. I can\'t pay, I\'m on a loan. Are you in front?',
    crane: 'Emeric Crane, House Crane. Berths off {noticeWorld} are fetching nine hundred a head, and I\'ve a Schedule number, so mine sail. I\'m short of hulls. Carry for me at a third. Steady, girl. Not you, the ship. You\'d be late if you thought about it long.',
    orme: 'Schedule job fourteen. Bonded stores and the customs archive off {noticeWorld}. Not passengers. There\'s no number for passengers yet. I did ask.' },
  '1.8': { front: 'Prynne, Customs. Well. Eleven boats and you. I\'m obliged to inspect, so I\'m inspecting, and it puts my cutter across Bale\'s line of fire for about four minutes. Take your time going past. I\'m slow at this.',
    tickets: 'Prynne, Customs. I\'ll want every berth ticket. Each one. I\'m slow at this.' },
  '1.9': { pike: '{ship}, this is Mose Pike, militia. There\'s two boats still loading on that pad and it\'s eight minutes out. I\'m going to go and get in its way. I\'d sooner not be the only one.',
    clear: 'Reeve Pike\'s boat is gone. The two on the pad didn\'t lift. {noticeWorld} isn\'t answering on any channel. I\'ve logged the time.',
    imber: 'So I\'ve been through the wreck with Joss. No galley, no bunks, no head, would you credit it, and one cabin the size of a ballroom. One. Whoever flies that doesn\'t share.',
    hail: 'No answer. No carrier.' },
  '1.10': { hobbs: 'Have you eaten? Sit. The assembly voted last night, forty to nine. No Schedule. The clutch-families won\'t leave a rock they\'ve held nine generations, so nobody\'s leaving. Bale\'s lot have called us non-compliant. Eben\'s hauling for the militia now, at his age. Eat that. I\'m not sitting, I\'ve stew on.',
    harrow: 'Harrow, militia. I\'ve nine boats and no roof for them, and you\'ve a hangar at {home} with berths empty. I counted. Put us in it and your old hulls fly with mine. It\'ll get your pad looked at. It\'ll get a notice on it, likely. I want that said before you answer.' },
  '1.11': { carried: 'You carried my first roll, and on time.',
    sorn: 'You\'ve seen one cleared now. My principals keep some carriers on. A white stripe down the hull, and their ships and the Federation\'s pass you through held ground. There\'s freight in there nobody else can reach. I was a ferryman. I took the stripe, and I\'m alive and writing letters. I don\'t ask twice in one Reach.',
    pip: 'Listen, I\'m not painting that. I do the stripe on this ship, kid. Sorry. Captain. I do it, and I\'m not doing that one. Get somebody off the pad.' },
  '1.12': { bale: 'Bale. Nobody goes up the Gate. That\'s the agreement, we don\'t provoke them. I baked for the squadron this morning and I\'d like them all home to eat it. Turn round.',
    harrow: 'Militia. Cut that drive. That\'s a white stripe and I\'ve been up since yesterday, so no, you\'re not \'just passing\'. Open it.',
    nox: 'Friend. Dreadnought. Everyone with any sense is going up for the war prices and I\'m the turnstile. {amount}. Is that hull new? I\'ve not seen those bays. Proceed, once you\'ve paid.' },
  '1.13': { imber: 'So the Gate\'s built to pass ships down, not up. Going up, a big drive holds it open about long enough for the launch, and the launch is forty tons with us in it. She stays here, Cap, and so does the hangar. I\'ve told her I\'m sorry. There\'s room for one thing more, and somebody wants the keys to {home}.',
    teller: 'I go with you. I\'m the registry core, and the core\'s nine kilos. The Office keeps a pad on the far side. Inspector Prynne told me he\'s been transferred there.',
    keys: 'The keys to {home}. The militia has asked for them and so has the bank. They can also stay locked.' }, // (the keys line is the sim\'s own, in Teller\'s voice: the design gives Imber one speech for both questions)
  '2.1': { prynne: 'Well, neighbour. Transferred, same day as you, would you credit it. I\'ll need the log. Sit a minute first, the jump\'s still in my knees.', // (the design's draft, 3b)
    pad: 'We are down on the Lane Office pad at {home}. The launch is forty tons and the yard has {aHull} on our account. About a third of the chart here is ringed white.',
    papers: 'Speaker Fallow\'s papers came up with us. The Colonies offer a farm pad at {place}: a berth and a hangar on their ground. The Office pad is ours by the day until you say.',
    endorse: 'The Office endorsement came up with us. It makes this pad at {place} a licensed berth, ours to keep. A licence can be revoked.',
    stripe: 'The stripe came up with us. Mr Sorn\'s principals keep a berth at {place} that nobody else may use.',
    none: 'No flag came up with us. The bank will mortgage a berth at {place}, a free port: {fee} on the account, repaid at fifteen in the hundred of what we earn. The Office pad is ours by the day until you say.' }, // (these four are the sim\'s own lines, in Teller\'s voice)
  '2.2': { clerk: 'Port office. First, your registry is on the non-compliance list. Then, this port is closed to you. We did not write the list. We keep it.', // (the design's draft, 3b)
    teller: 'Every port the Kessin clerk for has closed to us by regulation, on the same day: {n} of them. The list gives the reason as {why}. A fine paid to a port office reopens that port, {fine} each.', // (the sim's own line, in Teller's voice)
    held: 'The ringed ground here is held: {systems} systems under the Federation\'s hold, and Notices running on {k} worlds. The first runs out at {first} in {mins} minutes.',
    cleared: 'A white hull came down the Far Gate for {world}. Nobody stood in its way. {world} is cleared.' },
  // the captain's name running ahead of her (act.renown's word): light touches, never a new system
  fame: {
    eve: { known: 'Word on the militia net is that {ship} is in the Reach. Reeve Pike has stopped asking who else is coming.', famed: 'Pike\'s crews are saying {ship} will be there. They are saying it as if it were already in the log.', legend: 'Every militia channel over {world} is saying the same thing: {ship} is coming.' },
    pike: { famed: ' They say you\'ve a name for this. I\'d settle for you being there.', legend: ' They\'re saying you\'re the one who stops it. I don\'t hold with that sort of talk. I\'m asking anyway.' },
    arrive: { famed: 'Our name came up the Gate before we did. The Office pad has the registry on its board, and somebody has drawn a line under it.', legend: 'There are people at the pad rail, and one of them is holding up a board with our registry on it. Inspector Prynne says it is not regulation, and has not taken it down.' },
    rumour: {
      known: ['At {planet} they had our registry before we docked: a {rank} in {aHull}, they said. They had the hull wrong.', 'The port office at {planet} knew the ship by name. The clerk said she had heard it on the lane and wanted to see what it looked like.'],
      famed: ['In the bar at {planet} somebody was telling the day at {day} as if he had been there. He had the white hull bigger than it was.', 'At {planet} a hauler crew stood us a round for something we did, they said, two systems over. We had not been there.', 'They are telling it at {planet} before we dock: {ship}, the {rank}. Lowry says to let them.'],
      legend: ['At {planet} a dockhand asked Lowry whether it was true. She asked him what. He said all of it.', 'The berth at {planet} was cleared for us before we asked, and there were people on the gallery to watch us set down. Nobody asked for anything.', 'At {planet} they say the {rank} of {ship} has come at last. I have logged it as said.'] } },
  // held ground's last days (R5h): who brings word, in their own manner; and what Teller says of each ending (one drawn at a time)
  held: {
    // each speaker opens in their own manner (a few ways, in turn, never the same twice running) and may close with a line of their own,
    // about the captain's name and only theirs, at most once a Reach (R5-5): none is shared
    ask: {
      cotter: ['Cotter, militia. {world} is on its date in {mins} minutes. I\'ve three boats and no orders worth the name. Tell me what you\'re doing and I\'ll do the same.', 'Cotter again. {world}, {mins} minutes. The boats are fuelled, which is more than I can say for me.', 'It\'s Cotter. {world} has {mins} minutes on the paper. I can put two boats over the pad. Say what you want them for.'],
      yarrow: ['Yarrow, Late Frost. I\'ve a hold full of seed for {world} and they\'ve {mins} minutes left on the paper. Somebody tell me whether to land it or turn round.', 'Late Frost here. {world}\'s on the date in {mins} minutes and I\'ve pump parts for them nobody will sign for.', 'Bess Yarrow. They\'ve stopped answering me at {world}, but the paper says {mins} minutes. I\'d like to know what to do with nine farms\' worth of seed.'],
      loam: ['Eben Loam. I\'ve hauled to {world} forty years. They\'ve the last day on that paper, {mins} minutes of it. I\'m too old to stand in front of anything. You aren\'t.', 'Loam. {world}. {mins} minutes. I sold them their first pump, and I\'m not going to watch.', 'Old Loam, on the long channel. {world} has {mins} minutes. I knew most of the roll by their mothers.'],
      pax: ['Pax Rook, the mail. {world}: the Notice runs out inside {mins} minutes. {n} on the roll. I fly the news, I don\'t make it. What do I tell them?', 'Rook. Mail for {world}, and the date on top of the sack. {mins} minutes. I\'ll carry whatever you say.', 'Pax Rook. Bad news is still post. {world}, {mins} minutes, {n} names. I need an answer to fly.'],
      stile: ['Tam Stile. I\'m reading the roll for {world} off the Office board. {n} names, the same hand as ours was. {mins} minutes, Captain.', 'Stile. Another board, another roll: {world}. {mins} minutes. I count them out of habit now.', 'Deputy clerk Stile, of nowhere now. {world} has {mins} minutes. I keep thinking someone on this channel must be senior.'],
      lark: ['Chief, don\'t cut in. {world} has {mins} minutes and it is still deciding whether to be frightened. Somebody has to tell it.', 'Lark Ashe. {world} is on its date in {mins} minutes. The harbour there has not finished its first thought about it.', 'Chief. I am the only one here who hurries, so I\'m the one calling. {world}, {mins} minutes.'],
      kit: ['Cap! {world}\'s got {mins} minutes on the paper. Net Thirty\'s fuelled, the others are close behind. Are you in front again?', 'Cap, the purple one. {world}, {mins} minutes. My sisters say I\'m mad. Are you coming?', 'Kit. {world}. {mins} minutes. You know what I\'m going to ask.'] },
    close: {
      cotter: 'Harrow wrote that you went in with Pike. That will do for me.',
      yarrow: 'They talk about your day at the seed sheds. Mind you live up to it.',
      loam: 'I heard what you did beside Reeve Pike. I\'m old, not deaf.',
      pax: 'I carried the news of your day up two lanes. It was the only thing in the sack anybody wanted.',
      stile: 'Your registry is on the Office board here too. Somebody has pencilled "stood" beside it.',
      lark: 'The harbour has heard of you. It took it a long while, which for the harbour is quick.',
      kit: 'Everybody on the net knows you were in front of us, you know. I tell them anyway.' },
    warn: ['I put the roll for {world} on every channel the Office lists. {got} have gone out in their own boats so far. The rest are still on the pad.', 'Word is out to {world}. {got} of the {n} have lifted on their own. The squadron has logged the traffic and done nothing about it.', 'I sent the Notice\'s own list back to {world}, name by name. {got} have gone. It is not many, and it is not none.'],
    lift: ['We are off the pad at {world} with {got} aboard. The squadron watched us go.', '{got} lifted off {world} in the hold and every berth. Fares paid, most of them. Nobody asked for a Schedule number.', 'Off {world} with {got} aboard. Bale\'s people hailed twice and then stopped.'],
    broken: ['The white hull over {world} is wreckage. NOTICE BROKEN. {world} is answering on every channel.', 'We stood at {world} and it broke up. {world} stands. The squadron has gone very quiet.', 'NOTICE BROKEN at {world}. The white hull is in pieces, and the roll is somebody\'s waste paper now.'],
    lostBeaten: ['We stood at {world} and lost. It went past us to the pad.', 'It came through us at {world}. We are holed and the pad is not answering.'],
    lostLate: ['We were not over {world} in time. It reached the pad without us.', 'The window at {world} closed with the white hull still on the pad and us not beside it.'],
    cleared: ['A white hull came down the Far Gate for {world}. Nobody stood in its way. {world} is cleared.', '{world} is not answering. The date on the paper was today. I have logged the time, as before.', 'The Notice on {world} ran out. One white hull, no carrier, and then nothing on any channel.', 'The lights on {world} went out at the hour the paper gave. {n} names on the roll.'],
    clearedSome: ['{world} is cleared. {lifted} of the {n} got off before it; {left} did not.', 'The white hull came for {world} at the hour on the paper. {lifted} were off the pad by then. The rest are on the roll.', '{world} has gone dark. {lifted} lifted. I have the other {left} as the Office has them: names.'] },
  R5: { teller: 'The Notice on our pad at {home} runs out today. A white hull is eight minutes out and Captain Harrow has boats over the hangar. {stake} I can take us there or keep us clear. It is your pad.' },
};
const SLICE1 = ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8']; // what the day closes
export const CHAPTERS = [null, { n: 1, title: 'Notice', beats: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10', '1.11', '1.12'] }, { n: 2, title: 'Held Ground', beats: ['2.1', '2.2'], partial: true }, { n: 3, title: 'The Treatment', beats: [] }, { n: 4, title: 'Kept Kings', beats: [] }, { n: 5, title: 'The Home Gate', beats: [] }];

// The cards: who speaks, the options, and what Standing Orders answer when the captain does not (the design's table:
// absent / cautious / steady / bold; 'wait' means the card waits for the captain and then resolves as absent).
// "Lawful cargo" is the Standing Orders line for cargo jobs (S.standing.jobs.cargo), or the old auto-jobs switch before there were orders.
const lawful = S => { const o = S.story2.R.orders.lawful; if (o != null) return !!o; const so = standing(S); return so && so.jobs ? !!so.jobs.cargo && !(S.auto && S.auto.missions === false) : !!(S.auto && S.auto.missions); };
export const CARDS = {
  '1.1': { title: 'Customs', speaker: 'prynne', info: true, options: () => [{ id: 'ok', label: 'Hand over the watch log' }], cols: () => ({ absent: 'ok', C: 'ok', S: 'ok', B: 'ok' }) },
  '1.2': { title: 'Gate arrivals', speaker: 'penhale', recurring: 'R1',
    options: (S, c) => [{ id: 'port', label: 'Sell at port price', blurb: c.sale ? `${c.sale.what}: ${A.fmt(c.sale.port)}` : '' }, { id: 'market', label: 'Sell at what she\'ll bear (3×)', blurb: c.sale ? A.fmt(c.sale.port * 3) : '' }, { id: 'give', label: 'Give it' }, { id: 'pass', label: 'Not today' }],
    cols: S => { const o = order(S, 'arrivals') || 'port'; return { absent: o, C: o, S: o, B: o, order: `Gate arrivals: ${ARRIVALS[o]}` }; } },
  '1.2b': { title: 'A ship out of fuel', speaker: 'thatcher', info: true,
    options: S => [{ id: 'give', label: 'Pass them fuel (one jump)', disabled: S.ship.fuel < S.ship.d.jumpCost * 2, hint: S.ship.fuel < S.ship.d.jumpCost * 2 ? 'Not enough fuel to share' : '' }, { id: 'refuse', label: 'Fly on' }],
    cols: S => { const so = standing(S), f = so && so.hails && so.hails.fuel, o = f === 'give' || f === 'refuse' ? f : A.HAILS.fuel.choose(S); return { absent: o, C: o, S: o, B: o, order: f ? `A stranded ship asks for fuel: ${f}` : null }; } },
  '1.4': { title: 'The man with the list', speaker: 'sorn', major: 'M1', bar: true,
    options: (S, c) => [{ id: 'carry', label: 'Carry it', blurb: `${A.fmt(c.pay)} on delivery to the Lane Office at ${c.capital}. Lawful cargo.` }, { id: 'leave', label: 'Leave it', blurb: 'Factor Crane carries it instead.' }],
    cols: S => (lawful(S) ? { absent: 'carry', C: 'carry', S: 'carry', B: 'carry', order: 'Lawful cargo: yes' } : { absent: 'leave', C: 'leave', S: 'leave', B: 'leave', order: 'Lawful cargo: no' }) },
  '1.5': { title: 'Three offers', speaker: 'fallow', major: 'M2', bar: true,
    options: (S, c) => [
      { id: 'papers', label: 'Colonial papers', captainOnly: true, blurb: 'Colonies +1, Federation −1. Their price at their pads; Federation customs stop you twice as often.' },
      { id: 'endorse', label: 'Office endorsement', captainOnly: true, blurb: 'Federation +1, Colonies −1. Schedule work pays half again; held systems open to you.' },
      { id: 'advance', label: 'The advance', captainOnly: true, disabled: !!(c.adv && c.adv.none), hint: c.adv && c.adv.none ? `No bigger hull you are licensed to fly${c.adv.why ? `: ${an(c.adv.hull)} needs ${c.adv.why}` : ''}` : '', blurb: c.adv && c.adv.none ? 'The bank advances only toward a hull you may fly.' : c.adv ? `${A.fmt(c.adv.amount)} today toward ${an(c.adv.hull)}, a hull you are licensed to fly. 15% of what you earn until ${A.fmt(c.adv.owed)} is repaid. No flag.` : 'The price of a bigger hull today; 15% of what you earn until it is cleared.' },
      { id: 'none', label: 'None of them' }],
    cols: () => ({ absent: 'none', C: 'wait', S: 'wait', B: 'wait' }) },
  '1.6': { title: 'A Notice', speaker: 'stile', info: true, options: () => [{ id: 'ok', label: 'Acknowledge' }], cols: () => ({ absent: 'ok', C: 'ok', S: 'ok', B: 'ok' }) },
  '1.6b': { title: 'Held: Federation', speaker: 'bale', info: true, options: () => [{ id: 'ok', label: 'Acknowledge' }], cols: () => ({ absent: 'ok', C: 'ok', S: 'ok', B: 'ok' }) },
  '1.7': { title: 'The lift', speaker: 'kit', major: 'M3', bar: true,
    options: (S, c) => [
      { id: 'kit', label: 'Fly in front of Kit\'s boats', captainOnly: true, blurb: 'No pay. Colonies +1, Federation standing −15. The squadron may fire.' },
      { id: 'fares', label: 'Carry Crane\'s fares', blurb: 'Four times a passenger run\'s pay, each round trip.' },
      ...(c.endorsed ? [{ id: 'stores', label: 'Lift the stores', blurb: 'Schedule job fourteen: half again on the pay. Not passengers.' }] : []),
      { id: 'out', label: 'Stay out' }],
    cols: S => { const side = order(S, 'sided') ? (state0(S).R.loyalty === 'endorse' ? 'stores' : 'fares') : 'out'; return { absent: 'out', C: side, S: side, B: 'wait', order: `Work that takes a side: ${order(S, 'sided') ? 'yes' : 'wait for me'}` }; } },
  '1.8': { title: 'Customs', speaker: 'prynne', info: true, options: () => [{ id: 'ok', label: 'Stand by' }], cols: () => ({ absent: 'ok', C: 'ok', S: 'ok', B: 'ok' }) },
  '1.9': { title: 'The day', speaker: 'pike', major: 'M4',
    options: S => { const k = dayStars(S, 'won'); return [{ id: 'in', label: 'Go in with Pike', captainOnly: false, blurb: `A fight with the white hull: it ignores you until you hurt it. Win and the Notice is broken: ${k} Legacy Stars, more for every third of the people lifted, and a Command Mark (${MARKS[dayMark(S, 'won')].label}). Fight and lose, and the world is cleared: ${TUNE.stars} Legacy Stars and the Mark all the same.` },
      { id: 'clear', label: 'Stand clear', blurb: `Pike goes in alone and the world is cleared. ${TUNE.stars} Legacy Stars, a Trader Mark (${MARKS[dayMark(S, 'clear')].label}), and the Federation's thanks for keeping the agreement.` }]; },
    cols: S => ({ absent: 'clear', C: 'clear', S: 'clear', B: order(S, 'defend') ? 'in' : 'clear', order: `Defend friends: ${order(S, 'defend') ? 'yes' : 'no'}` }) },
  '1.9a': { title: 'After the day', speaker: 'harrow', info: true, options: () => [{ id: 'ok', label: 'Go on' }], cols: () => ({ absent: 'ok', C: 'ok', S: 'ok', B: 'ok' }) },
};
const ARRIVALS = { port: 'port price', market: 'market', give: 'give', pass: 'pass' };
const tollOrder = S => { const so = standing(S); return so && so.hails ? so.hails.toll : null; };
Object.assign(CARDS, {
  '1.10': { title: 'The vote, and the hangar', speaker: 'harrow', major: 'M5', bar: true,
    options: () => [{ id: 'open', label: 'Open the hangar', captainOnly: true, blurb: 'Colonies +1. Your stored hulls fly with the militia and the militia defends your home. The Federation revokes the berth licence, and a Notice will be served on the pad: while it stands the militia will move your home to another port for nothing.' }, { id: 'no', label: 'No' }],
    cols: () => ({ absent: 'no', C: 'no', S: 'no', B: 'no', order: 'The home is the captain\'s to risk' }) },
  '1.11': { title: 'The stripe', speaker: 'sorn', major: 'M6', bar: true,
    options: () => [{ id: 'take', label: 'Take the stripe', captainOnly: true, blurb: 'Held and cleared ground opens to you and no white hull comes for you or your home. Colonies −2, Rhask −1, the Rim marks you, and Pip leaves.' }, { id: 'no', label: 'No' }],
    cols: () => ({ absent: 'no', C: 'no', S: 'no', B: 'no', order: 'A loyalty is the captain\'s to change' }) },
  '1.12': { title: 'The picket', speaker: 'bale',
    options: () => [{ id: 'fight', label: 'Go up anyway', captainOnly: true, blurb: 'A fight, sized to the ship in front of it.' }, { id: 'back', label: 'Turn round' }],
    cols: () => ({ absent: 'back', C: 'back', S: 'back', B: 'back', order: 'Firing on a picket is the captain\'s call' }) },
  '1.12n': { title: 'The turnstile', speaker: 'nox',
    options: (S, c) => [{ id: 'pay', label: `Pay ${A.fmt(c.amount)}`, cost: c.amount, disabled: c.amount > S.credits, hint: c.amount > S.credits ? 'Not enough credits' : '' }, { id: 'fight', label: 'Open fire', captainOnly: true }, { id: 'back', label: 'Turn round' }],
    cols: S => { const t = tollOrder(S), o = t === 'pay' ? 'pay' : 'back'; return { absent: o, C: o, S: o, B: o, order: `A pirate demands a toll: ${t || 'wait for me'}` }; } },
  '2.1': { title: 'Customs', speaker: 'prynne', info: true, options: () => [{ id: 'ok', label: 'Hand over the watch log' }], cols: () => ({ absent: 'ok', C: 'ok', S: 'ok', B: 'ok' }) },
  '2.2': { title: 'Closed by regulation', speaker: 'kesclerk', info: true, options: () => [{ id: 'ok', label: 'Acknowledge' }], cols: () => ({ absent: 'ok', C: 'ok', S: 'ok', B: 'ok' }) },
  R5h: { title: 'A Notice runs out', speaker: 'pax', recurring: 'R5',
    options: (S, c) => [{ id: 'warn', label: 'Send word ahead', blurb: `Teller puts the roll on every channel. About ${(c.warn || 0).toLocaleString('en-US')} get out in their own boats; the world is still cleared. The Colonies notice, and so does the Federation.` },
      { id: 'lift', label: 'Fly the lift', blurb: `Make the pad before the date and take off about ${(c.lift || 0).toLocaleString('en-US')}, at fares. The squadron notes it.` },
      { id: 'stand', label: 'Stand at the day', blurb: 'Be there when the white hull comes, and fight it. Win and the Notice is broken; lose and the world is cleared.' },
      { id: 'leave', label: 'Leave it', blurb: 'The world is cleared on its date.' }],
    cols: S => { const sided = !!order(S, 'sided'), def = !!order(S, 'defend'); return { absent: 'leave', C: sided ? 'warn' : 'leave', S: sided ? 'warn' : 'leave', B: def ? 'stand' : sided ? 'lift' : 'leave', order: `Work that takes a side: ${sided ? 'yes' : 'wait for me'}; defend friends: ${def ? 'yes' : 'no'}` }; } },
  '2.1h': { title: 'A first home', speaker: 'teller', major: 'H2',
    options: (S, c) => [{ id: 'take', label: c.offer ? c.offer.label : 'Take the berth', captainOnly: true, blurb: c.offer ? c.offer.blurb : '' }, { id: 'stay', label: 'Stay on the Office pad' }],
    cols: () => ({ absent: 'stay', C: 'stay', S: 'stay', B: 'stay', order: 'The home is the captain\'s to choose' }) },
  R5: { title: 'The day, at home', speaker: 'teller', major: 'R5',
    options: () => [{ id: 'stand', label: 'Stand over the pad', blurb: 'A fight with the white hull, the militia beside you. Win and the home stands.' }, { id: 'leave', label: 'Keep clear', blurb: 'The pad is cleared: the home moves to the nearest open port, and what is still in the hangar and the warehouse is lost.' }],
    cols: S => ({ absent: 'leave', C: 'leave', S: 'leave', B: order(S, 'defend') ? 'stand' : 'leave', order: `Defend friends: ${order(S, 'defend') ? 'yes' : 'no'}` }) },
  '1.13': { title: 'What goes in the launch', speaker: 'imber', major: 'M7', noTimer: true,
    options: (S, c) => [...(c.earned || ['strongbox']).map(id => ({ id, captainOnly: true, ...LAUNCH[id] })), { id: 'stay', label: 'Not yet', blurb: 'Stay in this Reach.' }],
    cols: () => ({ absent: 'strongbox', C: 'strongbox', S: 'strongbox', B: 'strongbox' }) },
  '1.13k': { title: 'The keys', speaker: 'teller', major: 'M7', noTimer: true,
    options: (S, c) => (c.keys || ['bank', 'locked']).map(id => ({ id, captainOnly: true, ...KEYS[id] })),
    cols: () => ({ absent: 'locked', C: 'locked', S: 'locked', B: 'locked' }) },
});
const LAUNCH = { kit: { label: 'Kit Sorrel', blurb: 'A person: she flies beside you from the first minute in the next Reach.' }, stile: { label: 'Tam Stile and his families', blurb: 'People: their boat flies beside you from the first minute in the next Reach.' },
  proof: { label: 'The proof', blurb: 'White plate off the wreck, and Teller\'s recording of the day: the Colonies start by trusting you.' }, strongbox: { label: 'The strongbox', blurb: 'Ten times the purse you would arrive with.' } };
const KEYS = { militia: { label: 'The militia', blurb: 'The Reach you leave is the better defended for it.' }, bank: { label: 'The bank', blurb: 'The advance is cleared; or, with nothing owed, one Legacy Star.' }, locked: { label: 'Locked up', blurb: 'Nobody has it.' } };

// ---------------------------------------------------------------- state
const newW = () => ({ ch: 1, beats: {}, m: {}, file: [], slip: 0, fileOpen: false, route: 'unlisted', word: { fed: 0, kes: 0, aur: 0, reb: 0, ool: 0, rha: 0, tol: 0 },
  people: { pike: { alive: true, state: null, bond: 0 }, kit: { alive: true, state: null, bond: 0 } }, rival: { bond: 0, meets: 0, state: 'rival' }, rear: [], carry: [], seal: 'intact', crate: 'none', stripe: false, muster: 0, end: null, advance: null,
  marks: [], days: [] }); // marks: the Captain's Book Marks the story earned (MARKS); days: each world's day, { ch, world, outcome, stars, lifted, n }
const state0 = S => S.story2;
// The sim's Standing Orders (S.standing, brought up to date with any old switch written directly), if it has them.
const standing = S => { try { if (A && A.orders) return A.orders(S); } catch (err) { /* older sim */ } return S.standing && typeof S.standing === 'object' ? S.standing : null; };
// The story's own order lines (R1's answer, work that takes a side, defend friends) live in R.orders until the sim's panel carries them; a line of the same name in S.standing wins.
const order = (S, key) => { const so = S.standing; if (so && typeof so === 'object' && so[key] !== undefined) return so[key]; return S.story2.R.orders[key]; };
// How "a choice that is yours to make" is set: S.standing.decide ('wait' | 'cautious' | 'nerve'), else the old toggle.
export function decideMode(S) { const so = standing(S), d = so && so.decide; if (d === 'wait' || d === 'cautious' || d === 'nerve') return d; return S.auto && S.auto.decide ? 'nerve' : 'wait'; }
function autoFor(S, beat, ctx) {
  const def = CARDS[beat], c = def.cols(S), mode = decideMode(S);
  let pick = mode === 'wait' ? 'wait' : mode === 'cautious' ? c.C : (S.nerve === 'cautious' ? c.C : S.nerve === 'bold' ? c.B : c.S);
  const o = def.options(S, ctx || {}).find(x => x.id === pick);
  if (pick !== 'wait' && (!o || o.captainOnly || o.disabled)) pick = 'wait'; // rule 1: Teller takes only what is within orders
  const waits = !def.info && pick === 'wait';
  return { opt: pick === 'wait' ? c.absent : pick, waits, order: c.order || null, mode };
}

function rnd(S) { const R = S.story2.R; R.rn = (R.rn || 0) + 1; return mulberry(hashStr('tale' + S.seed + ':' + S.galIndex + ':' + R.rn))(); }
const fill = (S, text, extra = {}) => { const R = S.story2.R, pl = id => (id != null ? (A.planetById(S, id) || {}).name : '') || ''; const c = { noticeWorld: pl(R.world), capital: pl(R.capital), home: pl(R.home), n: (R.n || 0).toLocaleString('en-US'), ship: S.shipName || SHIPS[S.ship.type].name, ...extra }; return text.replace(/\{(\w+)\}/g, (m, k) => (c[k] != null ? c[k] : m)); };
function fx(S, o) { o._t = 1; S.fx.push(o); return o; }
function say(S, key, text, kind = 'story') { const sp = who(key); A.logMsg(S, key === 'teller' ? `Teller: ${text}` : `${sp.name}: "${text}"`, kind); return sp; }
function beatFx(S, id, key, text) { fx(S, { type: 'storyBeat', id, speaker: who(key), text }); }
const slipLabel = n => `${TUNE.file}/${n}`;
// Every card carries a slip of its own (issued when it first opens), and so does every entry Teller files without one.
function cardSlip(S, beat) { const st = S.story2, R = st.R; R.slips = R.slips || {}; if (!R.slips[beat]) { st.W.slip++; R.slips[beat] = st.W.slip; fx(S, { type: 'slip', n: st.W.slip, label: slipLabel(st.W.slip), card: beat }); } return R.slips[beat]; }
function file(S, id, option, by, note, ord) { const W = S.story2.W, R = S.story2.R, own = (R.slips && R.slips[id]) || (W.slip += 1); W.file.push({ slip: slipLabel(own), t: Math.round(S.t), ch: W.ch, id, option, by: by ? 'captain' : 'teller', order: by ? null : ord || null, note: note || '' }); if (W.file.length > 200) W.file.shift(); }
function slip(S, where) { const W = S.story2.W; W.slip++; W.fileOpen = true; fx(S, { type: 'slip', n: W.slip, label: slipLabel(W.slip), where: where || null }); return W.slip; }
function word(S, gov, d) { const W = S.story2.W, V = S.story2.R.revolt; W.word[gov] = clamp((W.word[gov] || 0) + d, -2, 2); if (S.rep[gov] != null) A.repAdd(S, gov, d * TUNE.wordRep); if (V) V.rep = { fed: S.rep.fed, reb: S.rep.reb }; route(S); }
function route(S) { const W = S.story2.W, m = W.m; W.route = W.stripe || m.M13 === 'give' ? 'kept' : (m.M2 === 'papers' || m.M3 === 'kit' || m.M4 === 'in' || m.M5 === 'open' || m.M9 === 'hold' || m.M12 === 'take') ? 'rebel' : 'unlisted'; }
function done(S, beat, how = 'done') { const st = S.story2; if (!st.W.beats[beat]) st.W.beats[beat] = how; st.R.cool = TUNE.cool; }
const notice = S => S.story2.R.notices.find(n => !n.pad) || null;      // the served world
const padNotice = S => S.story2.R.notices.find(n => n.pad) || null;   // the Notice on the home pad (an opened hangar)
const dayNotice = S => { const D = S.story2.R.day; return D && D.pad ? padNotice(S) : notice(S); };
const hops = (S, from) => A.bfsSys(S, from, 40, false);

// Chosen at galaxy start: the served world (an independent world of domPop or fewer, not a capital or yard, two to four jumps
// from home), the Gate-side edge system (a port out on the rim, a few jumps off), the Federation capital.
function pickWorlds(S, R) {
  const g = S.gal, start = g.systems[g.start], homePl = S.dockedAt || start.planets.find(p => p.inhabited), H = hops(S, g.start);
  R.home = homePl.id;
  const cap = g.systems.find(s => s.capital && s.gov === 'fed') || start; R.capital = (cap.planets.find(p => p.inhabited && p.services) || cap.planets[0]).id;
  const cands = [];
  for (const s of g.systems) { if (s.capital || s.yard || s.id === g.start) continue; const j = H.get(s.id); if (j == null) continue; for (const p of s.planets) if (p.inhabited && p.services) cands.push({ p, s, j }); }
  const rank = c => (c.s.gov === 'none' ? 0 : c.s.gov === 'pir' ? 9 : 3) + (c.p.pop <= WORLD.domPop ? 0 : 2) + (c.j >= 2 && c.j <= 4 ? 0 : c.j === 1 || c.j === 5 ? 1.5 : 4) + c.s.danger;
  cands.sort((a, b) => rank(a) - rank(b) || a.p.id - b.p.id);
  const w = cands[0] || { p: homePl, s: start };
  R.world = w.p.id; R.worldSys = w.p.sys; R.n = Math.max(1, w.p.pop) * 400 + (hashStr('roll' + S.seed + ':' + w.p.id) % 400);
  const far = s => Math.hypot(s.x - g.W / 2, s.y - g.H / 2);
  const ed = cands.filter(c => c.s.id !== w.s.id && c.s.gov !== 'pir').sort((a, b) => ((a.j >= 2 && a.j <= 5 ? 0 : 1) - (b.j >= 2 && b.j <= 5 ? 0 : 1)) || ((a.s.danger <= 0.4 ? 0 : 1) - (b.s.danger <= 0.4 ? 0 : 1)) || far(b.s) - far(a.s))[0] || w;
  const ang = Math.atan2(ed.s.y - g.H / 2, ed.s.x - g.W / 2);
  R.edge = ed.s.id; R.edgePort = ed.p.id; R.gate = { sys: ed.s.id, x: Math.cos(ang) * SYSTEM_RADIUS * 0.82, y: Math.sin(ang) * SYSTEM_RADIUS * 0.82, inbound: true };
}
function newR(S, W) {
  const R = { gal: S.galIndex, active: W.ch === 1 && S.galIndex === 0 && !W.end, clock: 0, acc: 0, lastT: null, rn: 0, cool: 60, hold: 0, stage: {}, wait: {}, open: null, queue: [], notices: [],
    orders: { arrivals: 'port', lawful: null, sided: false, defend: false, blockade: false, schedule: false }, slips: {}, revolt: null, picket: null, launch: null, padAt: null, dayEnd: 0, t110: 0, t111: 0, arrivals: { next: null, left: 0, applied: true, n: 0 }, rolls: null, loyalty: null, lift: null, day: null, slipCd: 0, purse: null, complete: false, dark: null, rivalSeen: 0, truce: 0 };
  if (R.active) pickWorlds(S, R);
  if (W.ch === 2 && S.galIndex === 1 && !W.end && !W.beats['2.1']) R.arr = { stage: 'pad', home: null, offer: null }; // chapter two's groundwork: arriving by launch
  if (W.ch === 2 && S.galIndex === 1 && !W.end) R.ch2 = { held: false, systems: [], reg: null, lastT: null }; // and its first beats: held ground, closed by regulation
  return R;
}
function fixRival(S) { // Reyk is the rival for the whole story
  const rv = S.rival; if (!rv) return; rv.name = NAMES.reyk; let r = null; try { r = LORE.rival(0, rv.name); } catch (err) { /* the name will do */ } if (r) { rv.persona = r.persona; rv.label = r.label; rv.intro = r.intro; }
}

// Ship names the story's own people fly (R4-24): no stranger's ship is given one. They are taken out of lore.js's name pools in
// place, once, at bind (a pool is never left empty).
export const RESERVED_SHIPS = ['Meridian Dawn', 'Borrowed Mule', 'Second Harvest', 'Patient Anna', 'Low Lamp', 'Net Thirty', 'Net Nine', 'Net Twelve', 'Parish Roll', 'Sudden Inheritance', 'Third Squadron', 'Late Frost', 'White hull', 'Pike\'s boat'];
function reserveNames() {
  const pools = LORE.NAMES && LORE.NAMES.ships; if (!pools) return;
  for (const pool of Object.values(pools)) if (Array.isArray(pool)) for (let i = pool.length - 1; i >= 0; i--) if (RESERVED_SHIPS.includes(pool[i]) && pool.length > 1) pool.splice(i, 1);
}
export function bind(api) {
  A = api; reserveNames();
  // two kinds of port news of the story's own (prices, the chart and the planet label read S.events as they do any other)
  if (!EVENTS.notice) EVENTS.notice = { name: 'Notice', desc: 'Held for clearance: food and medicine sell high, and passengers pay to leave', mult: { food: 1.6, water: 1.5, med: 1.8 } };
  if (!EVENTS.arrivals) EVENTS.arrivals = { name: 'Gate arrivals', desc: 'Ships down the Far Gate are buying food, water and medicine', mult: { food: 1.45, water: 1.35, med: 1.5 } };
  A.HAILS.tale = { choose(S, h) { return h.autoOpt; }, resolve(S, h, opt, byPlayer) { answer(S, h.beat, opt, byPlayer); } };
}

// Called at the start of every galaxy (a new game, a Gate crossing, and twice while a save is loading).
export function init(S, first) {
  if (!A) return;
  const old = S.story2, W = old && old.W ? old.W : newW();
  if (old && old.R && !first && old.R.gal !== S.galIndex) crossing(S, old);
  S.story2 = { v: 1, W, R: newR(S, W) }; S.notices = S.story2.R.notices;
  fixRival(S);
  // standing restarts at each nation's word
  for (const g of Object.keys(W.word)) if (W.word[g] && S.rep[g] != null && !first) A.repAdd(S, g, W.word[g] * TUNE.wordRep);
  if (W.next && !first) { arrive(S, W.next); W.next = null; }
}
// What came up in the launch (M7), on the far side.
function arrive(S, nx) {
  if (nx.carry === 'strongbox') { let hold = 0; for (const c of Object.values(S.ship.cargo)) hold += (c.cost || 0) * c.tons; S.credits = Math.round(S.credits + (S.credits + hold) * 9); // (ten times the purse she arrived with, some of it already in the hold)
    A.logMsg(S, 'The strongbox came up in the launch: ten times the purse.', 'story'); }
  else if (nx.carry === 'proof') { if (S.rep.reb < 25) A.repAdd(S, 'reb', 25 - S.rep.reb); A.logMsg(S, 'The white plate and the recording came up in the launch. The Colonies have seen both.', 'story'); }
  else if ((nx.carry === 'kit' || nx.carry === 'stile') && A.sized && A.npcOutfits) {
    const z = A.sized(S, GOV_FLEET.none, 0.5), name = nx.carry === 'kit' ? 'Net Thirty' : 'Parish Roll';
    S.fleet.push({ id: A.uid(), key: 'tale-' + nx.carry, type: z.type, outfits: A.npcOutfits(z.type), scale: z.scale, name, kind: 'hired', fee: Math.max(5, Math.round(A.stageRate(S) * 90 * WORLD.escortFee * 0.2)), hf: 1, power: Math.round(z.power), rank: z.rank.trim(), spk: who(nx.carry).id });
    A.logMsg(S, `${who(nx.carry).name} came up in the launch, and has found a boat: ${theName(name)} flies with us.`, 'story');
  }
  if (nx.keys === 'bank') { const W = S.story2.W; if (W.advance && W.advance.owed > 0) { W.advance = null; A.logMsg(S, 'The bank took the keys and cleared the advance.', 'story'); } else { S.stars = (S.stars || 0) + 1; A.logMsg(S, 'The bank took the keys. (+1 Legacy Star)', 'story'); } }
}
// The Gate was crossed: what was not reached is absent, and the Reach left behind is scored.
function crossing(S, old) {
  const W = old.W, R = old.R, ch = CHAPTERS[W.ch], L = R.launch && R.launch.ready ? R.launch : { carry: 'strongbox', keys: 'locked', absent: true }; // (M7 unanswered: the preselected answer)
  if (ch) for (const b of ch.beats) if (!W.beats[b]) W.beats[b] = 'absent';
  if (W.ch === 1 && !W.beats['1.13']) W.beats['1.13'] = L.absent ? 'absent' : 'done';
  if (!W.m.M7) W.m.M7 = `${L.carry}/${L.keys}`;
  const world = R.notices.filter(n => !n.pad), broken = world.filter(n => n.state === 'broken').length, clearedN = world.filter(n => n.state === 'cleared').length, score = broken - clearedN + (L.keys === 'militia' ? 1 : 0);
  W.rear.push({ ch: W.ch, state: score >= 0 && (broken || !clearedN || L.keys === 'militia') ? 'free' : 'held', keys: L.keys, broken, cleared: clearedN, score });
  W.carry.push({ ch: W.ch, what: L.carry }); W.next = { carry: L.carry, keys: L.keys, ch: W.ch };
  W.ch = Math.min(5, W.ch + 1); if (W.advance && W.advance.owed <= 0) W.advance = null;
}
// What opens the Far Gate in chapter one: the chapter's beats are all resolved. (Chapters two to five have no beats yet:
// the sim's old road, 80% charted and a Leviathan, stays the fallback there and here.)
// In a Reach whose chapter has beats the story alone opens the Far Gate; elsewhere the sim's old road (80% charted and a Leviathan) does.
export function storyGate(S) { const st = S.story2; if (!st) return false; const ch = CHAPTERS[st.W.ch]; return !!(st.R.active && ch && ch.beats.length && !ch.partial); } // (a chapter only begun, CHAPTERS[n].partial, keeps the old road)
export function gateRule(S) {
  const st = S.story2; if (!st) return { kind: 'old', text: 'The Far Gate opens when 80% of this Reach is charted and you fly a Leviathan.' };
  if (!storyGate(S)) { const ch = CHAPTERS[st.W.ch]; return { kind: 'old', open: false, text: ch && ch.partial ? `Chapter ${ch.n}, "${ch.title}", is only begun here: the Far Gate opens when 80% of this Reach is charted and you fly a Leviathan.` : 'No chapter is written for this Reach yet: the Far Gate opens when 80% of it is charted and you fly a Leviathan.' }; }
  const W = st.W, P = st.R.picket, left = CHAPTERS[W.ch].beats.filter(b => !W.beats[b]).length;
  if (gateOpen(S)) return { kind: 'story', open: true, text: 'The Far Gate is open: the picket on it is settled.' };
  if (P && P.state !== 'gone') return { kind: 'story', open: false, text: `The Far Gate opens when the picket on it is settled: ${who(P.who).name}, at ${S.gal.systems[st.R.edge].name}.` };
  return { kind: 'story', open: false, text: `The Far Gate opens at the end of this chapter (${left} beat${left === 1 ? '' : 's'} to go): whoever you crossed will be sitting on it, and must be settled with.` };
}
// Where the story pays Legacy Stars (the crossing's own stars are the sim's: act.starsForAscent).
function starSources(S) { const st = S.story2, W = st.W, R = st.R, d = W.days.find(x => x.ch === W.ch), live = st.R.active && !d; return { day: { in: [TUNE.dayStarsIn, TUNE.dayStarsMax], now: live && notice(S) ? dayStars(S, 'won') : null, clear: TUNE.stars, lost: TUNE.stars, lostIdle: TUNE.stars - 1, paid: d ? d.stars : null, outcome: d ? d.outcome : null }, bankKeys: 1, list: [
  { id: 'day', stars: d ? d.stars : TUNE.stars, label: d ? `The day at ${d.world}: ${d.outcome === 'won' ? 'went in, and broke the Notice' : d.outcome === 'lost' ? 'went in, and lost' : 'stood clear'}` : `The day a Notice runs out: ${TUNE.dayStarsIn} to ${TUNE.dayStarsMax} for going in (by how many were lifted), ${TUNE.stars} for standing clear, ${TUNE.stars} for going in and losing a fight (${TUNE.stars - 1} for going in and never fighting)`, got: !!d, once: true },
  { id: 'bankKeys', stars: 1, label: 'Leaving the keys with the bank, with no advance owing', got: false, available: !(W.advance && W.advance.owed > 0), once: false }] }; }
export function gateOpen(S) { const st = S.story2; if (!st) return false; const ch = CHAPTERS[st.W.ch]; return !!(storyGate(S) && ch.beats.every(b => st.W.beats[b])); }

export function serialize(S) {
  const st = S.story2; if (!st) return null;
  return JSON.parse(JSON.stringify({ v: st.v, W: st.W, R: { ...st.R, open: null, lastT: S.t } }));
}
export function deserialize(S, data) {
  if (!A) return;
  const d = data && data.story2;
  if (d && d.W && d.R) {
    const W = { ...newW(), ...d.W }, fresh = newR(S, W), R = { ...fresh, ...d.R, gal: S.galIndex, open: null, lastT: d.R.lastT ?? null };
    R.orders = { ...fresh.orders, ...(d.R.orders || {}) }; R.notices = Array.isArray(d.R.notices) ? d.R.notices : []; R.queue = Array.isArray(d.R.queue) ? d.R.queue : [];
    S.story2 = { v: 1, W, R }; S.notices = R.notices;
    for (const n of R.notices) { n.due = S.t + n.left; if (n.pad) continue; if (n.state === 'cleared') dark(S, A.planetById(S, n.planet)); if (n.state === 'served') hold(S, n); }
    if (R.revolt) S.gal.revolt = true; R.slips = R.slips || {}; if (d.R.arr) R.arr = d.R.arr; else if (!d.R.arr) R.arr = null;
  } else {
    // a save from before the story: the tale starts here, in whatever Reach this is, with nothing on file
    const W = newW(); W.ch = Math.min(5, (S.galIndex || 0) + 1);
    S.story2 = { v: 1, W, R: newR(S, W) }; S.notices = S.story2.R.notices;
  }
  fixRival(S);
}

// ---------------------------------------------------------------- cards: a hail, or a decision that holds the ship in port
const NOFLAG = ['sorn', 'teller', 'penhale', 'thatcher', 'stile', 'imber', 'lowry', 'pip'];
function openCard(S, beat, c) {
  const R = S.story2.R, W = S.story2.W, def = CARDS[beat]; if (R.open || S.hail || S.decision) return false;
  const lines = c.lines.map(([k, t]) => ({ speaker: who(k), text: fill(S, t, c.fill) })), sp = lines[lines.length > 1 && c.lead != null ? c.lead : 0].speaker;
  const text = lines.length === 1 ? `"${lines[0].text}"` : lines.map(l => `${l.speaker.name}: "${l.text}"`).join('\n\n');
  const options = def.options(S, c), auto = autoFor(S, beat, c);
  if (R.wait[beat] == null) R.wait[beat] = auto.waits ? COMBAT.decideT : def.info ? WORLD.hailT : 4;
  const budget = def.noTimer ? 1e9 : Math.max(def.info ? 4 : 3, R.wait[beat]), own = slipLabel(cardSlip(S, beat));
  // the tag is the speaker's nation; a card with more than one speaker, or one who flies no flag, wears none
  const g0 = lines.length === 1 && !NOFLAG.includes(c.lines[0][0]) ? lines[0].speaker.gov : null, gov = c.gov !== undefined ? c.gov : GOVS[g0] ? g0 : null;
  const tale = { beat, chapter: W.ch, major: def.major || null, recurring: def.recurring || null, slip: own, speakers: lines, captainOnly: options.filter(o => o.captainOnly).map(o => o.id), waits: auto.waits, order: auto.order, bar: !!def.bar, noTimer: !!def.noTimer };
  if ((S.mode === 'docked' && c.via !== 'hail') || c.via === 'decision') {
    S.decision = { id: A.uid(), kind: 'tale', beat, title: def.title, from: sp.name, gov, ent: { name: sp.name, speaker: sp }, speaker: sp, text, options, auto: auto.opt, total: budget, left: budget, tale, slip: tale.slip };
    fx(S, { type: 'decision', kind: 'tale', beat }); R.open = { beat, via: 'decision', id: S.decision.id, auto: auto.opt, order: auto.order };
  } else {
    if (S.mode !== 'space' || c.via === 'dock') return false;
    const h = { kind: 'tale', beat, wait: auto.waits, from: c.from || sp.name, gov, speaker: sp, text, options, autoOpt: auto.opt, tale, slip: tale.slip, title: def.title };
    if (c.ent && !c.ent.dead) h.ent = c.ent;
    if (!A.openHail(S, h)) return false;
    h.total = h.left = budget; h.auto = (options.find(o => o.id === auto.opt && !o.disabled) || options[options.length - 1]).id; R.open = { beat, via: 'hail', id: h.id, auto: h.auto, order: auto.order }; // (the answer is the story's table, not the sim's rule of thumb for waiting hails)
  }
  R.open.ctx = c.keep || null; R.open.deaths0 = S.stats.deaths || 0;
  for (const l of lines) fx(S, { type: 'storyBeat', id: beat, speaker: l.speaker, text: l.text });
  return true;
}
// The interface's (and the sim's) way in: answer the card in hand. While the card is still open this goes through the
// sim (so its own bookkeeping runs); the sim's hooks call it again once the card is closed, and that applies the choice.
export function answer(S, beat, opt, byPlayer = true) {
  const st = S.story2; if (!st || !A) return false; const R = st.R;
  if (S.hail && S.hail.kind === 'tale' && S.hail.beat === beat) return A.resolveHail(S, opt, byPlayer);
  if (S.decision && S.decision.kind === 'tale' && S.decision.beat === beat) return A.act.decide(S, opt, byPlayer);
  if (!R.open || R.open.beat !== beat) return false;
  const def = CARDS[beat], o = R.open;
  // a card that is the captain's, closed by a jump or a landing before its time was up, is not answered: it comes back
  if (!byPlayer && def.major && (R.wait[beat] || 0) > 1.5 && autoFor(S, beat, {}).waits) { R.open = null; return false; }
  R.open = null; delete R.wait[beat];
  if (!def.options(S, o.ctx || {}).some(x => x.id === opt)) opt = o.auto;
  RESOLVE[beat](S, opt, !!byPlayer, o);
  return true;
}
// A card the sim dropped without an answer (the ship that was hailing died, a beating cleared the channel).
function cardWatch(S) {
  const R = S.story2.R, o = R.open; if (!o) return;
  if ((S.hail && S.hail.id === o.id) || (S.decision && S.decision.id === o.id)) return;
  // The ship was lost with the card open. It is never answered for the captain: the sim holds the hail (S.hailHeld) and puts it back
  // when she is in a ship again, and the card waits for it; a card the sim did not hold is put away with its time left, and its beat
  // opens it again (as a decision in port, a hail in space). An information card closes as before.
  if (S.hailHeld && S.hailHeld.hail && S.hailHeld.hail.id === o.id) return;
  if ((S.stats.deaths || 0) > (o.deaths0 ?? Infinity) && CARDS[o.beat] && !CARDS[o.beat].info) {
    R.open = null; R.lostCards = (R.lostCards || 0) + 1; fx(S, { type: 'cardHeld', beat: o.beat, why: 'lost' });
    if (o.beat === 'R5h' && o.ctx && R.notices) { const n = R.notices.find(x => x.ch2 && x.planet === o.ctx.planet); if (n) n.asked = false; }
    if (o.beat === '1.12' || o.beat === '1.12n') { const P = R.picket; if (P) P.asked = false; delete R.slips[o.beat]; }
    return;
  }
  if (o.via === 'contest') { R.open = null; const l = S.lastHail; if (l && l.kind === 'contest' && l.t >= o.t0 - 0.01) purseAnswered(S, l.opt, l.byPlayer); else R.stage['1.3'] = null; return; }
  answer(S, o.beat, o.auto, false);
}

// ---------------------------------------------------------------- the beats
// 1.1 The first stop: a cutter comes alongside, copies the log, scans nothing.
function cutter(S) {
  let e = S.ents.find(x => x.taleRole === 'prynne' && !x.dead);
  if (!e) { e = S.ents.find(x => x.law && x.gov === 'fed' && !x.dead && !x.disabled && !A.hostileToPlayer(S, x) && !x.squadron) || A.spawnPatrol(S, 'fed', 'patrol', { byJump: true, solo: true }); e.taleRole = 'prynne'; e.t0 = S.t; }
  e.scanned = true; e.hailed = true; e.speaker = who('prynne'); e.ai.dest = { x: S.ship.x, y: S.ship.y };
  return e;
}
function b11(S, W, R) {
  if (W.beats['1.1'] || S.mode !== 'space' || R.cool > 0) return;
  if (!(S.stats.tonsMoved > 0 || R.clock > 360) || S.fight || S.ap.phase === 'jumping') return;
  if (!R.stage['1.1'] && !(A.sysOf(S).gov === 'fed' || S.ents.some(x => x.law && x.gov === 'fed' && !x.dead) || R.clock > 420)) return;
  R.stage['1.1'] = 1; const e = cutter(S);
  if (dist(e, S.ship) > 1400 && S.t - e.t0 < 12) return;
  openCard(S, '1.1', { lines: [['prynne', TEXT['1.1'].prynne]], ent: e, from: 'Customs cutter', gov: 'fed' });
}
// 1.2 The arrivals: a liner and four haulers down the Gate, buying food. Then every 15 to 25 minutes, as a market.
function arrivalsEvent(S, kind, secs) { const R = S.story2.R, pl = A.planetById(S, R.edgePort); S.events = S.events.filter(e => !(e.planet === pl.id && e.cause === 'tale')); S.events.push({ id: A.uid(), kind, planet: pl.id, sys: pl.sys, name: `${EVENTS[kind].name} on ${pl.name}`, desc: EVENTS[kind].desc, t0: S.t, until: S.t + secs, known: true, left: 3, cause: 'tale' }); S.gal.systems[pl.sys].known = true; }
function spawnArrivals(S, first) {
  const R = S.story2.R, G = R.gate, at = (i, r = 260) => ({ x: G.x * 0.9 + Math.cos(i * 1.3) * r, y: G.y * 0.9 + Math.sin(i * 1.3) * r }), ships = [];
  const mk = (type, i, name, role) => { const e = A.spawnNpc(S, type, { gov: 'none', role: 'trader', team: 'trader', at: at(i), name }); e.stranded = true; e.hailed = true; e.vx = e.vy = 0; e.adrift = -900; e.taleRole = role; e.arrival = true; ships.push(e); return e; };
  if (first) { const l = mk('liner', 0, 'Meridian Dawn', 'penhale'); l.speaker = who('penhale'); }
  const names = ['Borrowed Mule', 'Second Harvest', 'Patient Anna', 'Low Lamp'];
  for (let i = 0; i < (first ? 4 : 2 + ((rnd(S) * 2) | 0)); i++) { const e = mk('hauler', i + 1, first ? names[i] : null, first && i === 0 ? 'thatcher' : 'arrival'); if (first && i === 0) e.speaker = who('thatcher'); }
  if (first) { const c = A.spawnPatrol(S, 'fed', 'patrol', { at: { x: G.x * 0.7, y: G.y * 0.7 }, solo: true }); c.ai.dest = { x: G.x * 0.72, y: G.y * 0.72 }; c.scanned = true; }
  fx(S, { type: 'gateArrivals', sys: R.edge, ships, x: G.x, y: G.y, first: !!first });
  return ships;
}
function saleFor(S) {
  const R = S.story2.R, pl = A.planetById(S, R.edgePort); let tons = 0, port = 0, basis = 0; const keys = [];
  for (const id of ['food', 'water', 'med']) { const c = S.ship.cargo[id]; if (!c || c.mission != null || !c.tons) continue; tons += c.tons; port += A.priceAt(S, pl, id) * c.tons * 1.1; basis += (c.cost || 0) * c.tons; keys.push(id); }
  if (!tons) return { tons: 0, port: Math.round(A.stageRate(S) * 15), basis: 0, keys, what: 'ship\'s stores' };
  return { tons, port: Math.round(port), basis, keys, what: `${tons}t of food and medicine` };
}
function b12(S, W, R) {
  const Ar = R.arrivals;
  if (!W.beats['1.2']) {
    if (R.clock > TUNE.arrivalsAt && !R.stage.famine) { R.stage.famine = 1; arrivalsEvent(S, 'famine', 900); A.logMsg(S, `News: ${A.planetById(S, R.edgePort).name} is short of food. Ships are coming down the Far Gate there.`, 'event'); }
    if (R.clock > TUNE.arrivalsAbsent && S.sysId !== R.edge) { done(S, '1.2', 'absent'); Ar.next = TUNE.arrivalsEvery[0]; say(S, 'teller', `A liner came down the Far Gate at ${S.gal.systems[R.edge].name} and bought what it could. We weren't there. I've noted it.`); fx(S, { type: 'gateArrivals', sys: R.edge, ships: [], x: R.gate.x, y: R.gate.y, first: true }); return; }
    if (S.mode !== 'space' || S.sysId !== R.edge || !(A.hullRank(S.ship.type) > 0 || R.clock > TUNE.arrivalsAt)) return;
    if (!R.stage['1.2'] || R.stage['1.2'] !== S.arriveT) { if (!S.ents.some(e => e.taleRole === 'penhale' && !e.dead)) spawnArrivals(S, true); R.stage['1.2'] = S.arriveT; R.stage.t12 = S.t; return; }
    if (R.cool > 0 && S.t - R.stage.t12 < 30) return;
    if (S.t - R.stage.t12 < 3 || S.fight) return;
    const sale = saleFor(S), liner = S.ents.find(e => e.taleRole === 'penhale' && !e.dead);
    openCard(S, '1.2', { lines: [['penhale', TEXT['1.2'].penhale]], ent: liner, from: 'Meridian Dawn', sale, keep: { sale } });
    return;
  }
  // the recurring market, and R1 answered by the standing order
  if (Ar.next != null && Ar.next <= 0 && Ar.left <= 0) { Ar.left = TUNE.arrivalsLife; Ar.applied = false; Ar.n++; Ar.next = null; arrivalsEvent(S, 'arrivals', TUNE.arrivalsLife); A.logMsg(S, `News: more ships are down the Far Gate at ${S.gal.systems[R.edge].name}, buying food and medicine.`, 'event'); if (S.sysId === R.edge && S.mode === 'space') spawnArrivals(S, false); else fx(S, { type: 'gateArrivals', sys: R.edge, ships: [], x: R.gate.x, y: R.gate.y, first: false }); Ar.sysT = S.arriveT; }
  if (Ar.left > 0 && S.sysId === R.edge && S.mode === 'space' && Ar.sysT !== S.arriveT && !S.ents.some(e => e.arrival && !e.dead)) { Ar.sysT = S.arriveT; spawnArrivals(S, false); }
  if (Ar.left <= 0 && Ar.next == null) Ar.next = TUNE.arrivalsEvery[0] + rnd(S) * (TUNE.arrivalsEvery[1] - TUNE.arrivalsEvery[0]);
}
function arrivalsDock(S, plId) { // R1 again: the ship is on the pad at the edge while arrivals are buying, and the order answers
  const st = S.story2, R = st.R, Ar = R.arrivals; if (!st.W.beats['1.2'] || Ar.left <= 0 || Ar.applied || A.planetById(S, plId).sys !== R.edge) return;
  Ar.applied = true; const o = order(S, 'arrivals') || 'port', sold = (S.lastDockReport && S.lastDockReport.sold) || 0;
  if (o === 'pass') return;
  if (o === 'port') A.repAdd(S, 'reb', 1);
  else if (o === 'market') { const extra = Math.round(sold * 0.5); if (extra > 0) A.earn(S, extra, 'trade'); A.repAdd(S, 'reb', -1); }
  else if (o === 'give') { const back = Math.min(S.credits, Math.round(sold * 0.5)); if (back > 0) A.earn(S, -back, 'trade'); A.repAdd(S, 'reb', 2); }
  file(S, 'R1', o, false, `Gate arrivals at ${A.planetById(S, plId).name}`, `Gate arrivals: ${ARRIVALS[o]}`);
}
// 1.3 The purse: the rival's first meeting is always a race, for somebody else's money.
function b13tick(S, W, R) { // every tick: the rival is ours to speak for before the sim's own duel hail finds him (that one looks once a second, inside 900)
  if (W.beats['1.3'] || !S.rival) return;
  if (S.rival.meets > R.rivalSeen) { R.rivalSeen = S.rival.meets; R.stage['1.3'] = 'staged'; }
  if (R.stage['1.3'] !== 'staged' || S.mode !== 'space' || S.hail || R.open) return;
  const e = S.ents.find(x => x.rival && !x.dead && !x.hailed); if (!e) { if (!S.ents.some(x => x.rival && !x.dead)) { R.stage['1.3'] = null; S.rival.nextT = Math.min(S.rival.nextT, S.t + 180); } return; } // (we put in to port before he could speak: he looks for us again shortly)
  if (dist(e, S.ship) > 1000) return;
  e.hailed = true; e.taleRole = 'reyk';
  const purse = Math.max(200, Math.round(A.stageRate(S) * TUNE.purseSecs)), pol = S.policy; let ok = false;
  const d0 = (S.declined || [])[0] || null, f0 = S.fx.length, n0 = S.stats.declined || 0, T0 = S.declT ? S.declT.wager : undefined;
  S.policy = 'explorer'; try { ok = A.contestHail(S, e, purse); } finally { S.policy = pol; } // (a race is the explorer's contest: asked for by name)
  // The sim's own answer for a wager weighs our money, and declines it under careful spending. The purse is not our money: that
  // answer is taken back, so the log never says Teller declined a race that then runs (R4-19). The story's answer stands alone.
  if (S.declined && S.declined[0] && S.declined[0] !== d0 && S.declined[0].kind === 'wager') { S.declined.shift(); for (let i = S.fx.length - 1; i >= f0; i--) if (S.fx[i].type === 'declined' && S.fx[i].kind === 'wager') S.fx.splice(i, 1); S.stats.declined = n0; if (S.declT) { if (T0 === undefined) delete S.declT.wager; else S.declT.wager = T0; } }
  if (!ok || !S.hail || S.hail.kind !== 'contest') { e.ai.leave = true; R.stage['1.3'] = null; S.rival.nextT = Math.min(S.rival.nextT, S.t + 300); return; } // nowhere to race to, or dry tanks: he tries again in five minutes
  const h = S.hail, sp = who('reyk'), text = fill(S, TEXT['1.3'].reyk, { planet: h.destName });
  h.text = `"${text}"`; h.speaker = sp; h.from = sp.name; h.purse = true; h.title = 'The purse';
  h.tale = { beat: '1.3', chapter: W.ch, major: null, slip: slipLabel(cardSlip(S, '1.3')), speakers: [{ speaker: sp, text }], captainOnly: [], waits: true, order: null };
  h.slip = h.tale.slip; h.options[0].label = `Race him to ${h.destName} for the purse (${A.fmt(purse)})`; delete h.options[0].cost; h.options[0].disabled = false; h.options[0].hint = 'Losing costs nothing this once';
  h.auto = !S.contest && S.ship.hull >= S.ship.hullMax * 0.5 && !S.missions.some(m => m.rush) ? 'accept' : 'decline';
  h.tale.order = h.auto === 'accept' ? 'The purse is somebody else\'s money: racing for it is within orders' : S.contest ? 'Already in a contest' : S.missions.some(m => m.rush) ? 'A rush job comes first' : 'The hull is under half';
  R.open = { beat: '1.3', via: 'contest', id: h.id, t0: S.t, auto: h.auto }; R.stage['1.3'] = 'hailed'; e.speaker = sp;
  beatFx(S, '1.3', 'reyk', text);
}
function purseAnswered(S, opt, byPlayer) {
  const st = S.story2, W = st.W, R = st.R;
  W.rival.meets = Math.max(1, W.rival.meets + 1); done(S, '1.3');
  if (opt === 'accept' && S.contest) { R.purse = { by0: (S.stats.by && S.stats.by.duel) || 0 }; W.rival.bond += 1; }
  file(S, '1.3', opt === 'accept' ? 'race' : 'decline', byPlayer, 'Reyk\'s purse');
  say(S, 'lowry', TEXT['1.3'].lowry, 'crew'); beatFx(S, '1.3', 'lowry', TEXT['1.3'].lowry);
}
// 1.4 The man with the list (M1)
function b14(S, W, R) {
  if (W.beats['1.4'] || S.mode !== 'docked' || R.cool > 0) return; const pl = S.dockedAt; if (!pl || !pl.services || !pl.services.bar) return;
  const rank = A.hullRank(S.ship.type); if (pl.id === R.capital || pl.id === R.world) return; // (Sorn is not selling the Lane Office its own errand)
  if (!((rank >= 2 && pl.gov === 'none') || (rank >= 2 && R.clock > 40 * 60) || R.clock > TUNE.rollsAt)) return;
  if (notice(S)) { done(S, '1.4', 'absent'); return; }
  const pay = rollsPay(S), cap = A.planetById(S, R.capital);
  openCard(S, '1.4', { lines: [['dunmore', TEXT['1.4'].dunmore], ['sorn', TEXT['1.4'].sorn]], lead: 1, fill: { pay: pay === TUNE.rollsPay ? 'Six thousand' : A.fmt(pay) }, pay, capital: cap.name, keep: { pay, capital: cap.name } });
}
const rollsPay = S => { const p = Math.round(A.stageRate(S) * TUNE.rollsSecs / 500) * 500; return p > TUNE.rollsPay ? p : TUNE.rollsPay; };
function takeJob(S, m) {
  if (!A.acceptMission(S, m)) { const old = S.missions.find(x => !x.story && !x.string && !x.tale); if (old && S.missions.length >= 4) A.act.abandon(S, old); if (!A.acceptMission(S, m)) { m.t0 = S.t; if (m.rush) m.deadline = S.t + m.due; if (m.type === 'convoy') m.left = m.ships; S.missions.push(m); } }
  if (S.mode === 'docked' && S.dockedAt) A.planNext(S, S.dockedAt);
  return m;
}
const jumpsTo = (S, from, to) => (from === to ? 0 : (hops(S, from).get(to) ?? 6));
// ---- 1.5 Three offers (M2)
// Hythe advances the price of the biggest hull, up to two ranks up, that the captain is licensed to fly (act.licence: null when she may);
// none bigger than hers that she may fly, and there is nothing to advance (R4-8).
const licensed = (S, k) => { try { return !(A.act && typeof A.act.licence === 'function') || !A.act.licence(S, k); } catch (err) { return true; } };
function advanceOffer(S) {
  const r = A.hullRank(S.ship.type); let k = null;
  for (let i = Math.min(PLAYER_SHIPS.length - 1, r + 2); i > r; i--) if (licensed(S, PLAYER_SHIPS[i])) { k = PLAYER_SHIPS[i]; break; }
  if (!k) { const next = PLAYER_SHIPS[Math.min(PLAYER_SHIPS.length - 1, r + 1)]; let why = ''; try { why = A.act.licence ? A.act.licence(S, next) || '' : ''; } catch (err) { why = ''; } return { none: true, hull: SHIPS[next].name, type: next, why, amount: 0, owed: 0 }; }
  const amount = Math.max(0, Math.round(A.act.shipPrice(S, k))); return { hull: SHIPS[k].name, type: k, amount, owed: Math.round(amount * TUNE.advanceK) };
}
function b15(S, W, R) {
  if (W.beats['1.5'] || S.mode !== 'docked' || R.cool > 0 || !S.dockedAt || !S.dockedAt.inhabited) return;
  const known = ['fed', 'reb', 'aur', 'none'].some(g => (S.rep[g] || 0) >= 10);
  if (!(A.hullRank(S.ship.type) >= 3 || (known && R.clock > 40 * 60) || R.clock > TUNE.offersAt)) return;
  if (!W.beats['1.4'] && R.clock < TUNE.offersAt) return; // one thing at a time: the list comes first
  const adv = advanceOffer(S);
  openCard(S, '1.5', { lines: [['fallow', TEXT['1.5'].fallow], ['orme', TEXT['1.5'].orme], ['hythe', TEXT['1.5'].hythe]], adv, keep: { adv } });
}
function advanceTick(S, W, R) {
  const a = W.advance; if (!a || a.owed <= 0) return; const g = S.stats.gross || 0;
  if (a.gross0 == null || g < a.gross0) a.gross0 = g; const d = g - a.gross0; if (d <= 0) return; a.gross0 = g;
  const pay = Math.min(a.owed, Math.round(d * TUNE.advanceShare), Math.max(0, Math.floor(S.credits))); if (pay <= 0) return;
  A.earn(S, -pay, 'advance'); a.owed -= pay; a.paid = (a.paid || 0) + pay;
  if (a.owed <= 0) { a.owed = 0; A.logMsg(S, 'The bank\'s advance is cleared. Underwriter Hythe sends a card with a joke on it about premiums.', 'story'); }
}
// ---- 1.6 The Notice
function hold(S, n) { // the held system: Federation control, and the port news that moves the prices
  const sys = S.gal.systems[n.sys], ctl = S.control || (S.control = {});
  if (sys.gov !== 'fed') { const c = ctl[n.sys]; if (!c || !c.notice) ctl[n.sys] = { gov: 'fed', from: sys.gov, until: n.due + 30, notice: true }; else c.until = Math.max(n.due, S.t) + 30; }
  let ev = S.events.find(e => e.kind === 'notice' && e.planet === n.planet);
  if (!ev) { ev = { id: A.uid(), kind: 'notice', planet: n.planet, sys: n.sys, name: `Notice on ${n.world}`, desc: EVENTS.notice.desc, t0: n.t0, until: n.due + 30, known: true, left: 3, cause: 'tale' }; S.events.push(ev); }
  ev.until = Math.max(n.due, S.t) + 30;
}
function release(S, n) { const c = S.control && S.control[n.sys]; if (c && c.notice) { delete S.control[n.sys]; fx(S, { type: 'control', sys: n.sys, gov: c.from, from: 'fed', taken: false, notice: true }); } S.events = S.events.filter(e => !(e.kind === 'notice' && e.planet === n.planet)); }
function serve(S) {
  const st = S.story2, W = st.W, R = st.R, pl = A.planetById(S, R.world), sys = S.gal.systems[pl.sys];
  if (!W.beats['1.4']) W.beats['1.4'] = 'absent'; if (!W.m.M1) W.m.M1 = 'leave';
  const n = { planet: pl.id, sys: pl.sys, world: pl.name, t0: S.t, clock0: R.clock, total: TUNE.noticeLen, left: TUNE.noticeLen, due: S.t + TUNE.noticeLen, n: R.n, lifted: 0, home: pl.id === R.home, state: 'served', days: Math.ceil(TUNE.noticeLen / TUNE.noticeDay), held: 'fed' };
  R.notices.push(n); S.notices = R.notices; sys.known = true; hold(S, n);
  A.logMsg(S, fill(S, TEXT['1.6'].banner), 'story'); A.logMsg(S, `A Federation squadron has jumped into ${sys.name}. Held: Federation. Nine days.`, 'event');
  fx(S, { type: 'notice', world: pl.name, planet: pl.id, sys: pl.sys, until: n.due, n: n.n }); fx(S, { type: 'control', sys: pl.sys, gov: 'fed', from: sys.gov, taken: true, notice: true });
  W.beats['1.6'] = 'done'; R.stage.stile = jumpsTo(S, S.sysId, pl.sys) <= 4 ? 'hail' : 'relay'; R.stage.stileT = S.t;
}
function b16(S, W, R) {
  const n = notice(S);
  if (!n) {
    const at = R.rolls === 'delivered' ? TUNE.noticeCarry : TUNE.noticeLeave;
    if (R.clock >= at && !(R.open && R.open.beat === '1.4')) serve(S);
    return;
  }
  // Stile reads it out (a hail within four jumps; otherwise Pax Rook relays it as news), and Teller says whose roll it is
  if (R.stage.stile === 'hail' || R.stage.stile === 'relay') {
    const text = fill(S, TEXT['1.6'].stile), after = () => { R.stage.stile = 'done'; if (W.m.M1 === 'carry' && R.rolls === 'delivered') { const t = fill(S, TEXT['1.6'].teller); say(S, 'teller', t); beatFx(S, '1.6', 'teller', t); } };
    if (R.stage.stile === 'hail' && S.mode === 'space' && !S.fight && openCard(S, '1.6', { lines: [['stile', TEXT['1.6'].stile]], from: `Deputy clerk, ${n.world}`, via: 'hail' })) R.stage.stile = 'open';
    else if (R.stage.stile === 'relay' || S.t - R.stage.stileT > 45) { A.logMsg(S, `${who('pax').name}, relaying from ${n.world}: "${text}"`, 'story'); beatFx(S, '1.6', 'stile', text); after(); }
  }
  if (n.state !== 'served') return;
  // entering the held system: the squadron, and Bale
  if (S.mode === 'space' && S.sysId === n.sys) {
    if (R.stage.sqT !== S.arriveT) { R.stage.sqT = S.arriveT; let have = S.ents.filter(e => e.law && e.gov === 'fed' && !e.dead).length; const pl = A.planetById(S, n.planet);
      while (have < 3) { const e = A.spawnPatrol(S, 'fed', 'patrol', { at: { x: pl.x * 0.8 + 300 * have, y: pl.y * 0.8 - 200 * have }, frac: 0.36 }); e.squadron = true; e.occupier = true; e.scanned = true; have++; }
      const lead = S.ents.find(e => e.law && e.gov === 'fed' && !e.dead); if (lead) { lead.speaker = who('bale'); lead.taleRole = 'bale'; lead.squadron = true; }
      for (const e of S.ents) if (e.law && e.gov === 'fed') e.squadron = true;
    }
    if (!R.stage.bale && !S.fight && !(R.stage.stile === 'hail')) { const lead = S.ents.find(e => e.taleRole === 'bale' && !e.dead); if (openCard(S, '1.6b', { lines: [['bale', TEXT['1.6'].bale]], ent: lead, from: 'Third Squadron', gov: 'fed', via: 'hail' })) R.stage.bale = 1; }
  }
  noticeTick(S, n);
}
// A served Notice, once a second: its date, its hold on the system, a stroke as each day goes, and the day itself.
function noticeTick(S, n) {
  if (n.state !== 'served') return;
  n.due = S.t + n.left; if (!n.pad) hold(S, n);
  const d = Math.max(0, Math.ceil(n.left / TUNE.noticeDay)); if (d < n.days) { n.days = d; fx(S, { type: 'noticeDay', world: n.world, planet: n.planet, days: d, pad: !!n.pad }); }
  if (!n.pad && n.left <= TUNE.eveLen && !S.story2.R.day) startEve(S, n); // the last day: a countdown, and the militia forming up
  if (n.left <= 0) theDay(S, n);
}
// ---- 1.7 The lift (M3), as missions: out to the served world, and back with what was lifted
function b17(S, W, R) {
  const n = notice(S); if (W.beats['1.7'] || !n || n.state !== 'served' || S.mode !== 'docked' || R.cool > 0 || !S.dockedAt || !S.dockedAt.inhabited) return;
  if (!(jumpsTo(S, S.sysId, n.sys) <= 4 || R.clock - n.clock0 > 600)) return;
  if (n.left < 600) { done(S, '1.7', 'absent'); W.m.M3 = W.m.M3 || 'out'; return; }
  const endorsed = R.loyalty === 'endorse';
  openCard(S, '1.7', { lines: [['kit', TEXT['1.7'].kit], ['crane', TEXT['1.7'].crane], ...(endorsed ? [['orme', TEXT['1.7'].orme]] : [])], endorsed, keep: { endorsed } });
}
function liftLeg(S, leg) {
  const R = S.story2.R, L = R.lift, n = notice(S), from = S.dockedAt, world = n.world, out = leg === 'out', dest = out ? n.planet : L.port, destSys = A.planetById(S, dest).sys, j = jumpsTo(S, from.sys, destSys);
  const trip = A.tripTime(S, Math.max(1, j)), base = A.stageRate(S) * trip * 2, k = L.kind === 'fares' ? TUNE.farePay : L.kind === 'stores' ? TUNE.storesPay : 0;
  const titles = { kit: out ? `In front of Kit's boats, into ${world}` : `Kit's boats, out of ${world}`, fares: out ? `House Crane: empty berths to ${world}` : `House Crane: fares out of ${world}`, stores: out ? `Schedule job fourteen: to ${world}` : `Schedule job fourteen: bonded stores out of ${world}` };
  L.k = (L.k || 0) + 1;
  const m = { id: `tale-lift-${L.k}`, tale: 'lift', leg, lift: L.kind, type: L.kind === 'kit' && out ? 'convoy' : 'cargo', title: titles[L.kind], blurb: 'The lift', from: from.id, gov: L.kind === 'stores' ? 'fed' : L.kind === 'kit' ? 'reb' : null,
    dest, destSys, jumps: j, tons: 0, pay: Math.round(base * k * (out ? 0.1 : 0.9)), rush: true, soft: true, due: Math.round(trip * 1.6 + 60) };
  if (!m.pay) { m.rush = false; m.soft = false; m.unpaid = true; m.blurb = 'The lift: no fee asked'; } // (Kit's boats: no pay, so no "in good time, a quarter more" on nothing)
  if (m.type === 'convoy') m.ships = 3;
  L.id = m.id; L.leg = leg; if (out) L.counted = false; return takeJob(S, m);
}
function liftCount(S, n, k = 1) { // people off the pad: every kind of run lifts some (the stores come with the archive's clerks)
  const R = S.story2.R, L = R.lift, got = Math.max(1, Math.round(n.n * (L.kind === 'kit' ? TUNE.kitLift : L.kind === 'fares' ? TUNE.fareLift : TUNE.storesLift) * k));
  n.lifted = Math.min(n.n, n.lifted + got); fx(S, { type: 'noticeLifted', world: n.world, planet: n.planet, lifted: n.lifted, n: n.n }); return got;
}
function liftArrived(S, n) { // on the pad of the served world: people (or stores, and their clerks) come aboard
  const R = S.story2.R, L = R.lift, got = liftCount(S, n);
  A.logMsg(S, `${L.kind === 'stores' ? `Bonded stores and the customs archive are aboard at ${n.world}, and ${got.toLocaleString('en-US')} clerks and theirs with them` : `${got.toLocaleString('en-US')} taken off ${n.world}`}: ${n.lifted.toLocaleString('en-US')} of ${n.n.toLocaleString('en-US')} lifted.`, 'story');
  L.id = null; L.next = 'back'; L.counted = true;
}
// A hangar ship set to the run (act.taleShip): she stays 'idle' to the sim, with job.lift set, and makes a run every TUNE.liftRun seconds.
export function shipLift(S, id, on = true) {
  const st = S.story2; if (!st || !A) return false; const L = st.R.lift, n = notice(S), r = (S.hangar || []).find(x => x.id === id || String(x.id) === String(id)); if (!r) return false;
  if (!on) { if (r.job && r.job.lift) { delete r.job.lift; delete r.job.liftT; fx(S, { type: 'fleetReport', id: r.id, name: r.name, kind: 'lift', result: 'recalled' }); } return true; }
  if (!L || !L.kind || L.kind === 'out' || !n || n.state !== 'served') { fx(S, { type: 'refused', what: 'shipLift', why: 'There is no lift to fly' }); return false; }
  if (r.job.kind !== 'idle') { if (!A.shipJob || !A.shipJob(S, r.id, 'idle')) { fx(S, { type: 'refused', what: 'shipLift', why: 'She is not in the hangar' }); return false; } }
  r.job.by = 'captain'; r.job.lift = L.kind; r.job.liftT = 0; fx(S, { type: 'fleetReport', id: r.id, name: r.name, kind: 'lift', result: 'sent', by: 'captain' }); return true;
}
function liftShips(S) {
  const R = S.story2.R, L = R.lift, n = notice(S), on = !!(L && L.kind && L.kind !== 'out' && n && n.state === 'served');
  for (const r of S.hangar || []) { const j = r.job; if (!j || !j.lift) continue;
    if (!on || j.kind !== 'idle') { delete j.lift; delete j.liftT; fx(S, { type: 'fleetReport', id: r.id, name: r.name, kind: 'lift', result: 'recalled' }); continue; }
    j.liftT = (j.liftT || 0) + 1; if (j.liftT < TUNE.liftRun) continue; j.liftT = 0;
    const got = liftCount(S, n, TUNE.liftShipK), k = L.kind === 'fares' ? TUNE.farePay : L.kind === 'stores' ? TUNE.storesPay : 0, pay = Math.round(A.stageRate(S) * TUNE.liftRun * 0.1 * k); if (pay > 0) A.earn(S, pay, 'fleet');
    L.shipRuns = (L.shipRuns || 0) + 1; fx(S, { type: 'fleetReport', id: r.id, name: r.name, kind: 'lift', result: 'run', lifted: got, earned: pay });
    A.logMsg(S, `${theName(r.name, true)} is back from ${n.world} with ${got.toLocaleString('en-US')}: ${n.lifted.toLocaleString('en-US')} of ${n.n.toLocaleString('en-US')} lifted.`, 'fleet');
  }
}
function liftTick(S, W, R) {
  liftShips(S);
  const L = R.lift, n = notice(S); if (!L || !L.kind || L.kind === 'out') return;
  const m = L.id ? S.missions.find(x => x.id === L.id) : null;
  if (L.id && !m) { L.id = null; L.next = L.next || 'out'; } // lost or dropped: the run starts again
  if (!n || n.state !== 'served') { if (m && m.leg === 'out') { A.act.abandon(S, m); L.id = null; } if (!L.id) L.kind = L.next === 'back' ? L.kind : 'out'; if (L.kind === 'out') return; }
  if (m) {
    // Kit's boats wear their own names; and the squadron's patience has an end
    if (m.type === 'convoy') { let i = 0; for (const e of S.ents) if (e.convoy === m && !e.named) { e.named = true; e.name = ['Net Thirty', 'Net Nine', 'Net Twelve'][i++ % 3]; if (e.name === 'Net Thirty') e.speaker = who('kit'); } }
    if (m.leg === 'out' && S.mode === 'space' && S.sysId === n.sys) {
      if (!W.beats['1.8'] && !S.fight) { const e = cutter(S); if (dist(e, S.ship) < 1400 || S.t - e.t0 > 10) openCard(S, '1.8', { lines: [['prynne', L.kind === 'kit' ? TEXT['1.8'].front : TEXT['1.8'].tickets]], ent: e, from: 'Customs cutter', gov: 'fed', via: 'hail' }); }
      if (L.kind === 'kit') { if (R.stage.truceT !== S.arriveT) { R.stage.truceT = S.arriveT; R.truce = Math.max(R.truce, TUNE.truceLater); } if (R.truce <= 0 && !R.stage.fired) { R.stage.fired = S.arriveT; for (const e of S.ents) if (e.squadron && !e.dead && e.taleRole !== 'prynne') { e.hostileP = true; e.provoked = true; } A.logMsg(S, 'The squadron has stopped waiting. Third Squadron is firing on the boats.', 'combat'); } }
    }
    return;
  }
  R.stage.fired = null;
  if (S.mode !== 'docked' || S.decision || !S.dockedAt || !S.dockedAt.inhabited) return;
  if (L.next === 'back') { if (!L.port || L.port === S.dockedAt.id) { L.next = 'out'; L.runs++; return; } L.next = null; liftLeg(S, 'back'); return; }
  if (n.state === 'served' && n.left > 420) { if (S.dockedAt.id === n.planet) { liftArrived(S, n); return; } if (!L.port || L.port === n.planet) L.port = S.dockedAt.id; L.next = null; liftLeg(S, 'out'); }
}
// ---- 1.9 The day (M4), staged. The Notice's last day is a countdown on screen while Reeve Pike's militia forms up over the
// world, a boat at a time (phase 'eve'). On the date the Far Gate's ring flares, and one white hull comes down it and crosses to
// the world at an even speed: "eight minutes out" (R.day.left is the seconds until it reaches the pad). Pike's card opens as it
// closes ('card').
//   Stand clear ('clear'): we watch it cross. The militia boats break off; Pike goes at it alone, his boat is destroyed, and the
//   world is cleared.
//   Go in ('in'): it ignores us until we hurt it (it crosses on with its guns cold: fight 'crossing'); then it answers (a boss
//   fight, and its crossing stops while it fights: 'answering'); broken below TUNE.breakAt it stops fighting for the ground and
//   makes for the pad, faster ('breaking'), and Pike puts his boat in the way. If it reaches the pad, the day is lost.
// Firing on it, whatever the card said, is going in. The pad's own day (R5, an opened hangar) keeps the plainer form further down.
const LIVE = { card: 1, in: 1, clear: 1 };
function startEve(S, n) {
  const R = S.story2.R; R.day = { phase: 'eve', pad: false, left: TUNE.dayWindow, total: TUNE.dayWindow, militia: 1, fight: null, hp: 1, deaths0: S.stats.deaths || 0, spawned: 0, arr: null };
  fx(S, { type: 'dayEve', world: n.world, planet: n.planet, sys: n.sys, left: Math.max(0, n.left) });
  fx(S, { type: 'militia', world: n.world, sys: n.sys, boats: 1, of: TUNE.militiaBoats });
  say(S, 'teller', `The Notice on ${n.world} has one day left. Reeve Pike's militia boat is over the pad, and he has asked for others to form up with him.`);
  const w = fameWord(S, 'reb'); if (w !== 'unknown') say(S, 'teller', fill(S, TEXT.fame.eve[w], { world: n.world })); // (the name runs ahead)
}
function eveTick(S, n, D) {
  const f = clamp(1 - n.left / TUNE.eveLen, 0, 1), want = Math.min(TUNE.militiaBoats, 1 + Math.floor(f * TUNE.militiaBoats));
  if (want > D.militia) { D.militia = want; fx(S, { type: 'militia', world: n.world, sys: n.sys, boats: want, of: TUNE.militiaBoats }); A.logMsg(S, want >= TUNE.militiaBoats ? `${want} militia boats are formed up over ${n.world} under Reeve Pike. Two more boats are still loading on the pad.` : `Another militia boat has formed up over ${n.world}: ${want} of ${TUNE.militiaBoats}.`, 'story'); }
  if (S.sysId === n.sys && S.mode === 'space') militiaUp(S, n, D);
}
function theDay(S, n) {
  const st = S.story2, R = st.R; n.left = 0; if (n.days !== 0) { n.days = 0; fx(S, { type: 'noticeDay', world: n.world, planet: n.planet, days: 0, pad: !!n.pad }); }
  // a pad the captain moved away from in time is cleared with nobody on it
  if (n.pad && !(S.home && S.home.planet === n.planet)) { n.state = 'cleared'; fx(S, { type: 'cleared', world: n.world, planet: n.planet, sys: n.sys, pad: true }); say(S, 'teller', `A white hull came for our old pad at ${n.world} and found it empty. We had moved.`); return; }
  n.state = 'due'; R.cool = 0;
  if (n.pad) { R.day = { phase: 'card', pad: true, left: TUNE.dayWindow, ext: 0, hp: 1, deaths0: S.stats.deaths || 0 }; say(S, 'teller', `The Notice on our pad at ${n.world} has run out. One white hull has come down the Far Gate for it. I hailed it. ${TEXT['1.9'].hail}`); return; }
  const D = R.day && !R.day.pad && R.day.phase === 'eve' ? R.day : (R.day = { pad: false, militia: 1, fight: null, hp: 1, spawned: 0, arr: null });
  Object.assign(D, { phase: 'card', left: TUNE.dayWindow, total: TUNE.dayWindow, deaths0: S.stats.deaths || 0, t0: S.t, geo: null });
  const gs = S.gal.systems[R.edge];
  fx(S, { type: 'gateFlare', sys: R.edge, x: R.gate.x, y: R.gate.y });
  fx(S, { type: 'ownerCross', world: n.world, planet: n.planet, sys: n.sys, from: R.edge, eta: S.t + D.left });
  say(S, 'teller', `The Notice on ${n.world} has run out. The Far Gate flared at ${gs ? gs.name : 'the edge'}. One white hull has come down it, no running lights, and it is crossing to ${n.world} at an even speed: eight minutes out. The squadron is opening a lane for it. I hailed it. ${TEXT['1.9'].hail}`);
}
// Where the white hull comes into the world's system (on the Gate's side, TUNE.crossFrom out, inside the jump ring) and how fast it goes.
function dayGeo(S, n) {
  const R = S.story2.R, D = R.day; if (D.geo) return D.geo;
  const g = S.gal, pl = A.planetById(S, n.planet), ws = g.systems[n.sys], gs = g.systems[R.edge], P = { x: pl.x, y: pl.y }, apart = gs && gs.id !== ws.id;
  let ux = apart ? gs.x - ws.x : R.gate.x - pl.x, uy = apart ? gs.y - ws.y : R.gate.y - pl.y, m = Math.hypot(ux, uy) || 1; ux /= m; uy /= m;
  const reach = (vx, vy) => { const b = P.x * vx + P.y * vy, c = P.x * P.x + P.y * P.y - (SYSTEM_RADIUS * 0.95) ** 2; return -b + Math.sqrt(Math.max(0, b * b - c)); };
  let d = Math.min(TUNE.crossFrom, reach(ux, uy));
  if (d < TUNE.crossFrom * 0.5) { m = Math.hypot(P.x, P.y) || 1; ux = -P.x / m; uy = -P.y / m; d = Math.min(TUNE.crossFrom, reach(ux, uy)); } // (a pad out at the rim on the Gate's side: it comes in across the star)
  return (D.geo = { P, E: { x: P.x + ux * d, y: P.y + uy * d }, v: d / D.total });
}
// Where it is now: along its line to the pad, at its even speed (from where it broke off, once broken).
function hullAt(S, n) { const D = S.story2.R.day, G = dayGeo(S, n), br = D.fight === 'breaking' && D.from, F = br ? D.from : G.E, k = clamp(D.left / (br ? D.leg : D.total), 0, 1); return { x: G.P.x + (F.x - G.P.x) * k, y: G.P.y + (F.y - G.P.y) * k }; }
const ownerEnt = S => S.ents.find(e => e.owner && !e.dead) || null;
function ownerShip(S, n) {
  const D = S.story2.R.day; let o = ownerEnt(S); if (o) return o;
  const type = 'frigate', k = Math.max(0.05, A.fleetRef(S) * TUNE.ownerSize / A.npcPower(type)), at = hullAt(S, n);
  o = A.spawnNpc(S, type, { gov: 'none', role: 'own', team: 'trader', scale: { hp: k, dmg: k * TUNE.dayGuns }, at, name: 'White hull' }); o.x = at.x; o.y = at.y;
  daySize(S, D, o);
  o.owner = true; o.gov2 = 'own'; o.hailed = true; o.scanned = true; o.law = false; o.war = false; o.provoked = true; o.bounty = 0; o.noLoot = true; o.speaker = null; o.occupier = true; o.canBoost = false;
  o.hull = o.hullMax * clamp(D.hp || 1, 0.05, 1);
  A.pilotFor(S, o); if (o.pilot) { o.pilot.cow = 0; o.pilot.breakAt = 0; }
  D.oid = o.id; D.seen = true; setOwner(S, n, o);
  fx(S, { type: 'ownerHull', e: o, x: o.x, y: o.y, sys: n.sys, pad: false });
  return o;
}
// Sized to the flagship as she is when it first comes in (and the same after a load): hull and shield from how long her guns need
// to burn through it, its fire rate (e.rage) from how long its guns would need to kill her. Escorts and the militia's boats count.
function daySize(S, D, o) {
  if (!D.size) { const sh = S.ship, esc = 1 + 0.5 * S.ents.filter(e => e.escort && !e.dead).length, mil = S.ents.filter(e => (e.taleRole === 'militia' || e.taleRole === 'pike') && !e.dead).reduce((a, e) => a + ((e.d && e.d.dps) || 0), 0) + Math.max(0, TUNE.militiaBoats - 1 - S.ents.filter(e => e.taleRole === 'militia' && !e.dead).length) * 40, // (the boats not yet in the system count at a kestrel's guns)
    guns = Math.max(25, (sh.d && sh.d.dps) || 0) * esc + mil * TUNE.dayMil, ehp = (sh.hullMax + sh.shieldMax) * esc;
    const want = Math.max(guns * TUNE.dayLast, ehp * TUNE.dayFloor), have = Math.max(1, o.hullMax + o.shieldMax), m = want / have;
    const Q = TUNE.dayQ, q = +(Q[0] + rnd(S) * (Q[1] - Q[0])).toFixed(3);
    D.size = { hull: Math.round(o.hullMax * m), shield: Math.round(o.shieldMax * m), q, rage: +clamp(ehp / (TUNE.dayLast * 2) / Math.max(1, (o.d && o.d.dps) || 1), 0.2, 12).toFixed(3) }; }
  o.hullMax = D.size.hull; o.shieldMax = D.size.shield; o.shield = o.shieldMax; o.dayRage = D.size.rage;
}
// It hurts in step with its wounds: for each share of its strength (hull, shield, and the shield it raises again as it breaks) the
// flagship burns away, she loses D.size.q of hers, q drawn for the day between TUNE.dayQ. Above about 0.8 she is beaten, or runs
// and it reaches the pad, before it dies; so a careless captain loses about a third of days, and a quick one fewer. Whatever the
// sim's gunnery does against a small or quick hull, its rate of fire (e.rage) is put right every few seconds to keep that step.
function dayPace(S, D, o) {
  const sh = S.ship, e = sh.hull + sh.shield, oe = o.hull + o.shield, P = D.pace || (D.pace = { e0: sh.hullMax + sh.shieldMax, last: e, olast: oe, mine: 0, its: 0, n: 0, near: 0 });
  P.mine += Math.max(0, P.last - e); P.its += Math.max(0, P.olast - oe); P.last = e; P.olast = oe;
  const near = dist(o, sh) <= 1300; if (near) P.near = (P.near || 0) + 1;
  if (S.mode === 'space' && !sh.dead) { o.ai.cover = sh; o.ai.coverT = S.t + 3; } // (it answers her: the militia's boats are in its way, not its quarry)
  if (++P.n < 2 || !near) return; P.n = 0;
  const W = D.size.hull + 2 * D.size.shield, want = Math.max(D.size.q * (P.its / W) * P.e0, P.e0 * P.near / TUNE.dayGrind) + P.e0 * 0.04, k = clamp(1 + (want - P.mine) / (0.1 * P.e0), 0.6, 2);
  D.size.rage = +clamp(D.size.rage * k, 0.05, 60).toFixed(3); o.dayRage = D.size.rage; o.rage = o.dayRage * (D.fight === 'breaking' ? 1.25 : 1);
}
// What it is to us in this phase: hostile (a target, a job and a boss) only once we have gone in; and a boss once it answers.
function setOwner(S, n, o) {
  const D = S.story2.R.day, inn = D.phase === 'in';
  o.hostileP = inn; o.rage = (o.dayRage || 1) * (D.fight === 'breaking' ? 1.25 : 1); o.ai.dest = A.planetById(S, n.planet);
  o.mission = inn ? o.mission || { id: 'tale-day', tale: 'day', title: `Stood with Reeve Pike at ${n.world}`, pay: Math.round(A.stageRate(S) * 180), dead: false, hp: D.hp || 1 } : null;
  if (inn && (D.fight === 'answering' || D.fight === 'breaking')) { if (!(S.encounter && S.encounter.owner)) { S.encounter = { kind: 'boss', t0: S.t, id: o.id, phase: 1, owner: true }; fx(S, { type: 'encounter', kind: 'boss', e: o, x: o.x, y: o.y, owner: true }); } S.encounter.day = D.fight; }
}
// Every tick, while it crosses: placed on its line at its even speed, and its guns held cold while it is ignoring us.
function dayMove(S) {
  const R = S.story2.R, D = R.day, n = notice(S); if (!n || S.sysId !== n.sys || S.mode !== 'space') return;
  if (D.pikeGo) for (const e of S.ents) if (e.pikeStays && !e.dead) { e.ai.leave = false; e.ai.broken = false; if (e.yielded) e.yielded = false; }
  const o = ownerEnt(S); if (!o) return; D.pos = { x: o.x, y: o.y };
  if (D.fight === 'answering' || o.disabled) return;
  const G = dayGeo(S, n), at = hullAt(S, n), a = Math.atan2(G.P.y - at.y, G.P.x - at.x), v = D.fight === 'breaking' && D.from ? dist(D.from, G.P) / Math.max(1, D.leg) : G.v;
  const cold = D.phase === 'card' || D.fight === 'crossing' || (D.phase === 'in' && !D.fight) || (D.phase === 'clear' && !D.pikeGo);
  o.x = at.x; o.y = at.y; o.vx = Math.cos(a) * v; o.vy = Math.sin(a) * v; o.thrust = 0; if (cold) o.ang = a; // (guns hot, it turns as it likes to bring them to bear, and keeps its line)
  if (cold) for (let i = 0; i < (o.cd || []).length; i++) o.cd[i] = Math.max(o.cd[i], 0.5);
  // until we have hurt it, nothing else can: Pike's boat only gets in its way
  // (and a stray shot while Teller flies is not hurting it: only the captain's own fire is going in)
  if ((D.phase === 'card' || D.phase === 'clear') && !S.manual) o.pdmg = 0;
  if ((D.phase === 'card' || D.phase === 'clear') && !((o.pdmg || 0) > 0)) { if (o.holdHull == null) o.holdHull = o.hull; o.hull = Math.max(o.hull, o.holdHull); }
}
// The white hull's shield does not come back on its own while it fights (the sim's NPC recharge, on a shield this size, outran a
// Bulwark's guns): only when it breaks for the pad does it raise it again (o.shLow is the most it may hold). Every tick, chapter one's
// day and chapter two's stands both.
function holdShield(o) { if (!o || o.dead) return; if (o.shLow == null || o.shield < o.shLow) o.shLow = o.shield; else if (o.shield > o.shLow) o.shield = o.shLow; }
// On the day the world's system is the scene: nobody else's fight starts there, and what is passing through goes on its way.
function quiet(S) {
  S.spawnT = Math.max(S.spawnT || 0, 5); S.encT = Math.max(S.encT || 0, 3); S.ambT = Math.max(S.ambT || 0, 5);
  for (const e of S.ents) if (!e.dead && !e.dayQuiet && !(e.owner || e.taleRole || e.squadron || e.escort || e.convoy || e.mine || e.drone || e.mission || e.picket || e.arrival || e.rival || e.occupier || e.law)) { e.dayQuiet = true; e.ai.leave = true; if (e.team === 'pirate') { e.hostileP = false; e.truce = true; } }
}
// Pike's militia over the pad, in the white hull's lane: as many as have formed up, Pike first (never again once he is dead).
function militiaUp(S, n, D) {
  if (D.arr !== S.arriveT) { D.arr = S.arriveT; D.spawned = 0; }
  for (const e of S.ents) if ((e.taleRole === 'pike' || e.taleRole === 'militia') && e.post && !e.feud && !e.ai.leave && !e.dead) e.ai.dest = e.post; // (they hold their posts: a boat at its post would otherwise wander off to the next waypoint)
  if (D.spawned >= D.militia) return;
  const W = S.story2.W, G = dayGeo(S, n), L = dist(G.E, G.P) || 1, ux = (G.E.x - G.P.x) / L, uy = (G.E.y - G.P.y) / L, o = ownerEnt(S);
  while (D.spawned < D.militia) {
    const i = D.spawned++, pike = i === 0; if (pike && W.people.pike && W.people.pike.alive === false) continue;
    if (!pike && D.phase === 'clear' && D.pikeGo) continue; // (they have broken off)
    const side = i % 2 ? 1 : -1, off = 150 * Math.ceil(i / 2), at = { x: G.P.x + ux * (300 + 90 * i) - uy * side * off, y: G.P.y + uy * (300 + 90 * i) + ux * side * off };
    const e = A.spawnNpc(S, 'kestrel', { gov: 'reb', role: 'militia', team: 'reb', at, name: pike ? 'Pike\'s boat' : 'Militia boat' });
    e.taleRole = pike ? 'pike' : 'militia'; if (pike) e.speaker = who('pike'); e.hailed = true; e.scanned = true; e.war = false; e.law = false; e.ai.dest = at; e.post = at;
    if (!pike && o && (D.fight === 'answering' || D.fight === 'breaking')) { e.feud = o; e.feudT = S.t + 3600; }
    if (pike && o && D.phase === 'clear' && D.pikeGo) { e.feud = o; e.feudT = S.t + 3600; }
  }
}
function dayFx(S, n, phase, text) { const D = S.story2.R.day; fx(S, { type: 'dayPhase', phase, world: n.world, planet: n.planet, sys: n.sys, left: Math.max(0, Math.round(D.left)), hp: D.hp }); if (text) say(S, 'teller', text); }
// The captain is taken to a fight the story has set (the white hull, the picket): there, he goes for it; elsewhere, he makes for it.
function goFight(S, sys, note) {
  const here = S.sysId === sys;
  if (here && S.mode === 'space') { if (!S.manual && !S.ap.flee && S.ap.phase !== 'jumping' && S.ap.phase !== 'landing') { S.course = null; S.ap.route = []; S.ap.goal = { patrol: true }; S.ap.patrolT = 0; S.ap.plan = S.ap.note = note; } }
  else if (here && S.mode === 'docked') { if (!S.hold && !S.auto.hold) S.ap.timer = Math.min(S.ap.timer, 1); }
  else if (!S.manual && S.mode === 'space' && S.ap.phase !== 'jumping' && !(S.course && S.course[S.course.length - 1] === sys) && !(S.ap.route.length && S.ap.route[S.ap.route.length - 1] === sys)) A.act.plotCourse(S, sys);
  else if (!S.manual && S.mode === 'docked' && !(S.course && S.course[S.course.length - 1] === sys)) { A.act.plotCourse(S, sys); if (!S.hold && !S.auto.hold) S.ap.timer = Math.min(S.ap.timer, 1); }
}
function b19(S, W, R) {
  const D = R.day; if (!D) return; if (D.pad) { b19pad(S, W, R); return; }
  const n = notice(S); if (!n) return;
  if (D.phase === 'eve') { if (n.state === 'served') eveTick(S, n, D); return; }
  if (!LIVE[D.phase]) return;
  if (n.state === 'due') hold(S, n);
  if (D.phase === 'in' && (S.stats.deaths || 0) > D.deaths0) { dayLost(S, n, 'beaten'); return; }
  const here = S.sysId === n.sys && S.mode === 'space'; let o = null;
  if (here) { quiet(S); o = ownerShip(S, n); militiaUp(S, n, D); D.hp = clamp(o.hull / o.hullMax, 0.05, 1); if (o.disabled) { A.killShip(S, o, S.ship); return; } } // (it is not boarded: it burns)
  if (o && (o.pdmg || 0) > 0 && (D.phase === 'card' || D.phase === 'clear')) { if (S.manual) goIn(S, n); else o.pdmg = 0; } // the captain fired on it: that is going in, whatever the card said (a stray shot under Teller is not)
  if (D.phase === 'card') {
    if (D.left <= 0) { absentDay(S, n); return; }
    if (!(R.open || S.hail || S.decision)) { const w = fameWord(S, 'reb'); openCard(S, '1.9', { lines: [['pike', TEXT['1.9'].pike + (TEXT.fame.pike[w] || '')]], from: 'Reeve Pike', gov: 'reb' }); }
    return;
  }
  if (D.phase === 'clear') { if (!D.pikeGo && D.left <= TUNE.pikeIn) pikeGoes(S, n, D); if (D.left <= 0) clearArrive(S, n); return; }
  // going in
  goFight(S, n.sys, `Standing with Reeve Pike at ${n.world}`);
  if (here && !S.manual) { const sh = S.ship; if (sh.hull > sh.hullMax * TUNE.dayStand) { S.ap.standT = Math.max(S.ap.standT || 0, S.t + 2); if (S.ap.flee) S.ap.flee = false; } } // (gone in, she stays in: Teller runs only once the hull is past saving)
  if (o) {
    if (!D.fight) { D.fight = 'crossing'; dayFx(S, n, 'crossing', `It has not turned. It is crossing to ${n.world} as if we were not here, guns cold. Reeve Pike's boat is over the pad.`); }
    if (D.fight === 'crossing' && (o.pdmg || 0) > 0) answering(S, n, o);
    else if (D.fight === 'answering') { D.ansT = (D.ansT || 0) + 1; if (D.hp <= TUNE.breakAt || D.ansT > TUNE.answerMax) breaking(S, n, o); }
    if (D.fight === 'answering' || D.fight === 'breaking') dayPace(S, D, o);
    if (D.fight === 'breaking') { const pk = S.ents.find(e => e.taleRole === 'pike' && !e.dead), P = dayGeo(S, n).P; if (pk) pk.ai.dest = { x: (o.x + P.x) / 2, y: (o.y + P.y) / 2 }; }
  } else if (D.fight === 'answering') breaking(S, n, null); // we went out of the system: it goes on for the pad
  if (D.left <= 0 && D.fight !== 'answering') dayLost(S, n, D.fight === 'breaking' ? 'reached' : D.fight === 'crossing' ? 'unfired' : 'late');
}
function answering(S, n, o) {
  const D = S.story2.R.day; D.fight = 'answering'; D.ansT = 0; setOwner(S, n, o);
  for (const e of S.ents) if (e.taleRole === 'militia' && !e.dead) { e.feud = o; e.feudT = S.t + 3600; }
  dayFx(S, n, 'answering', 'We have hurt it, and it has turned on us. It has stopped crossing while it fights. The militia boats are in with us.');
}
function breaking(S, n, o) {
  const D = S.story2.R.day, G = dayGeo(S, n), F = o ? { x: o.x, y: o.y } : D.pos || hullAt(S, n);
  const v = Math.max(G.v * TUNE.breakK, ((S.ship.d && S.ship.d.speed) || 200) * TUNE.breakRun); // (a chase: about half her speed, so she can stay on it, and must)
  D.fight = 'breaking'; D.from = F; D.leg = D.left = Math.max(TUNE.breakMin, dist(F, G.P) / v); // (never a short run: broken close to the pad, it goes the slower) if (o) { setOwner(S, n, o); o.shield = Math.max(o.shield, o.shieldMax * TUNE.breakShield); o.shLow = o.shield; if (D.pace) D.pace.olast = o.hull + o.shield; } // (it puts everything into its shield and runs)
  dayFx(S, n, 'breaking', `It has broken off and is making for the pad at ${n.world}, faster now. Reeve Pike is putting his boat in its way.`);
}
// Going in, from the card or (having fired on it) from wherever we were.
function goIn(S, n) {
  const R = S.story2.R, D = R.day; D.fired = true;
  if (D.phase === 'card') { if (R.open && R.open.beat === '1.9' && answer(S, '1.9', 'in', true)) return; if (R.open && R.open.beat === '1.9') R.open = null; RESOLVE['1.9'](S, 'in', true, {}); return; }
  if (D.phase === 'clear') wentIn(S, n, true, null);
}
function wentIn(S, n, by, o) {
  const st = S.story2, W = st.W, R = st.R, D = R.day, was = D.phase;
  W.m.M4 = 'in'; D.phase = 'in'; D.deaths0 = S.stats.deaths || 0; D.pikeGo = false;
  if (S.sysId !== n.sys) D.left = Math.max(D.left, TUNE.dayWindow * 0.75); // (out of sight: the window is kept wide enough to get there)
  if (was === 'clear') { for (const f of W.file) if (f.id === '1.9' && f.option === 'clear') { f.option = 'in'; f.note = `Stood clear, then went in at ${n.world}`; } }
  else file(S, '1.9', 'in', by, `Went in with Pike at ${n.world}`, o && o.order);
  route(S); const mins = Math.max(1, Math.round(D.left / 60)), e = ownerEnt(S); if (e) setOwner(S, n, e);
  for (const x of S.ents) if (x.taleRole === 'pike' && !x.dead) { x.feud = null; x.ai.dest = x.post || x.ai.dest; }
  A.logMsg(S, `${D.fired ? 'We have fired on the white hull, and that is going in. ' : ''}Going in with Reeve Pike. ${n.world}, ${mins} minute${mins === 1 ? '' : 's'}.`, 'story');
  dayFx(S, n, 'in');
}
function standClear(S, n, by, o) {
  const st = S.story2, W = st.W, D = st.R.day;
  W.m.M4 = 'clear'; D.phase = 'clear'; file(S, '1.9', 'clear', by, `Stood clear of ${n.world}`, o && o.order); route(S);
  A.logMsg(S, by ? `Standing clear of ${n.world}. Reeve Pike is going in.` : `Teller: Going in beside Reeve Pike is not within my orders. We are standing clear of ${n.world}.`, 'story');
  const e = ownerEnt(S); if (e) setOwner(S, n, e);
  dayFx(S, n, 'clear');
}
function pikeGoes(S, n, D) {
  D.pikeGo = true; const o = ownerEnt(S);
  for (const e of S.ents) { if (e.taleRole === 'pike' && !e.dead && o) { e.feud = o; e.feudT = S.t + 3600; e.ai.dest = o; A.pilotFor(S, e); if (e.pilot) { e.pilot.cow = 0; e.pilot.breakAt = 0; } e.ai.broken = false; e.ai.leave = false; e.pikeStays = true; } if (e.taleRole === 'militia' && !e.dead) e.ai.leave = true; } // (he does not break off: that is the point of him)
  dayFx(S, n, 'pike', W0(S).people.pike && W0(S).people.pike.alive === false ? null : `The other militia boats have broken off. Reeve Pike has not. He is going at it alone.`);
}
const W0 = S => S.story2.W;
// The card was never answered, and the white hull is at the pad: the absent answer, and the end of it.
function absentDay(S, n) {
  const R = S.story2.R;
  if (R.open && R.open.beat === '1.9') { R.wait['1.9'] = 0; if (!answer(S, '1.9', 'clear', false) && R.day.phase === 'card') { R.open = null; RESOLVE['1.9'](S, 'clear', false, {}); } }
  else if (R.day.phase === 'card') RESOLVE['1.9'](S, 'clear', false, { order: autoFor(S, '1.9', {}).order });
  if (R.day.phase === 'clear') clearArrive(S, n);
}
function clearArrive(S, n) {
  if (S.sysId === n.sys && S.mode === 'space') ownerShip(S, n);
  pikeDies(S); worldCleared(S, n);
  const t = fill(S, TEXT['1.9'].clear); say(S, 'teller', t); beatFx(S, '1.9', 'teller', t);
  for (const f of S.story2.W.file) if (f.id === '1.9') f.note = `${f.note}; ${n.world} cleared`;
  A.repAdd(S, 'fed', TUNE.clearFed); A.logMsg(S, 'Commander Bale\'s office has logged the day as passing without incident. The Federation thanks the ship for keeping the agreement.', 'rep');
  dayPay(S, n, 'clear'); done(S, '1.9'); afterDay(S);
}
// What the day pays (docs/PROGRESSION.md 3.5): going in, 2 Legacy Stars and one per third of the people lifted, at most 5, and a
// Command Mark; standing clear, 3 and a Trader Mark; going in and losing, one fewer than standing clear (and still the Command Mark).
export function dayStars(S, outcome, why) {
  if (outcome === 'clear') return TUNE.stars; if (outcome === 'lost') return why === 'late' || why === 'unfired' ? TUNE.stars - 1 : TUNE.stars; // (lost bravely: beaten, or it got past while we fought)
  const n = S.story2 && notice(S), third = n && n.n > 0 ? Math.floor((3 * n.lifted) / n.n + 1e-9) : 0; return Math.min(TUNE.dayStarsMax, TUNE.dayStarsIn + third);
}
function earnMark(S, key, why) { const W = S.story2.W, m = { id: `${MARKS[key].node}.c${W.ch}`, ...MARKS[key], ch: W.ch, gal: S.galIndex, t: Math.round(S.t), why: why || null }; if (W.marks.some(x => x.id === m.id)) return W.marks.find(x => x.id === m.id); W.marks.push(m); fx(S, { type: 'markEarned', ...m }); return m; }
function dayPay(S, n, outcome, why) {
  const st = S.story2, W = st.W, R = st.R, k = dayStars(S, outcome, why), m = earnMark(S, dayMark(S, outcome), outcome);
  S.stars = (S.stars || 0) + k; R.day.outcome = outcome; R.day.stars = k;
  W.days.push({ ch: W.ch, world: n.world, outcome, stars: k, lifted: n.lifted, n: n.n });
  fx(S, { type: 'dayOutcome', outcome, world: n.world, planet: n.planet, sys: n.sys, stars: k, lifted: n.lifted, n: n.n, mark: { ...m } });
  A.logMsg(S, `The day at ${n.world} is in the log. (+${k} Legacy Star${k === 1 ? '' : 's'}) A Mark for the Captain's Book: ${m.label}, ${m.branch === 'command' ? 'Command' : 'Trader'}.`, 'story');
  R.queue.push({ what: 'after', left: TUNE.afterDelay, outcome, world: n.world, n: 0 });
}
// A little after the day: one of the chapter's people says what they think of it (beat '1.9a', a card), chosen among those
// alive (lore.js after.day.*), and Teller files its own entry (log.after.day.*).
const AFTER = { won: ['pike', 'harrow', 'hobbs', 'kit', 'fallow'], lost: ['harrow', 'hobbs', 'kit', 'fallow', 'prynne'], clear: ['hobbs', 'harrow', 'fallow', 'prynne', 'bale'] };
export function afterSpeakers(S, outcome) { const P = S.story2.W.people; return (AFTER[outcome] || []).filter(k => !(P[k] && P[k].alive === false)); }
function afterLog(S, q) { // Teller's entry for the file (f.log on the day's entry), said once
  if (q.logged) return; q.logged = true; let log = ''; try { log = LORE.line(`log.after.day.${q.outcome}`, { planet: q.world }) || ''; } catch (err) { /* the file keeps its note */ }
  if (log) { say(S, 'teller', log); q.log = log; for (const f of S.story2.W.file) if (f.id === '1.9') f.log = log; }
}
function aftermath(S, q, docked) {
  const ks = afterSpeakers(S, q.outcome); afterLog(S, q);
  if (!ks.length) return true;
  const k = q.k || (q.k = ks[Math.floor(rnd(S) * ks.length) % ks.length]); let line = q.line;
  if (line == null) { try { line = LORE.lineBy(who(k).id, `after.day.${q.outcome}`, { ship: S.shipName || SHIPS[S.ship.type].name }) || ''; } catch (err) { line = ''; } q.line = line; }
  const m = /^[^"]*?:\s*"([\s\S]*)"\s*$/.exec(line), text = m ? m[1] : line.replace(/^"|"$/g, ''); if (!text) return true;
  if (!openCard(S, '1.9a', { lines: [[k, text]], via: docked ? 'decision' : 'hail', from: who(k).name, gov: null })) return false;
  fx(S, { type: 'aftermath', outcome: q.outcome, speaker: who(k), text, log: q.log || null });
  return true;
}
function dark(S, pl) { // a cleared world: nobody answers, nothing is sold, its lights are out
  if (!pl) return; const st = S.story2;
  if (S.dockedAt === pl && S.mode === 'docked') { st.R.dark = pl.id; return; }
  pl.cleared = true; pl.inhabited = false; pl.services = null; pl.pop = 0; pl.closed = false; if (pl.tribute) { pl.tribute = null; S.tribute = (S.tribute || []).filter(x => x !== pl.id); }
  if (S.boards) delete S.boards[pl.id]; st.R.dark = null;
  for (const m of S.missions.slice()) if (m.dest === pl.id) { A.act.abandon(S, m); A.logMsg(S, `${m.title}: nobody is answering at ${pl.name}. Job lost.`, 'mission'); }
}
// The world's day is over, whichever way: what was not reached before it is absent, and the chapter goes on to the vote.
function afterDay(S) {
  const st = S.story2, W = st.W, R = st.R; R.day.phase = 'over'; R.dayEnd = R.clock;
  for (const b of SLICE1) if (!W.beats[b]) W.beats[b] = 'absent';
  if (W.m.M3 !== 'kit') W.people.kit = { ...(W.people.kit || {}), alive: false, state: 'gone' };
  if (R.lift) R.lift.kind = R.lift.next === 'back' || R.lift.id ? R.lift.kind : 'out';
  route(S);
}
function ownerGoes(S) { for (const e of S.ents) { if (e.owner && !e.dead) { e.hostileP = false; e.mission = null; e.ai.leave = true; } if (e.squadron || e.taleRole === 'militia') e.ai.leave = true; } if (S.encounter && S.encounter.owner) S.encounter = null; }
function worldCleared(S, n) {
  n.state = 'cleared'; release(S, n); dark(S, A.planetById(S, n.planet));
  fx(S, { type: 'cleared', world: n.world, planet: n.planet, sys: n.sys }); ownerGoes(S);
}
// ---- the day at home (R5): the Notice on an opened hangar's pad. A card, then a fight over the pad inside a window.
function padHull(S, n, hostileP) {
  const D = S.story2.R.day; let o = ownerEnt(S); if (o) return o;
  const pl = A.planetById(S, n.planet), type = 'frigate', k = Math.max(0.05, A.fleetRef(S) * TUNE.ownerSize * TUNE.padSize / A.npcPower(type));
  o = A.spawnNpc(S, type, { gov: 'none', role: 'own', team: 'trader', scale: { hp: k, dmg: k }, byJump: true, name: 'White hull' });
  o.owner = true; o.gov2 = 'own'; o.hailed = true; o.scanned = true; o.law = false; o.war = false; o.hostileP = !!hostileP; o.provoked = true; o.bounty = 0; o.noLoot = true; o.speaker = null; o.occupier = true;
  o.hull = o.hullMax * clamp(D.hp || 1, 0.05, 1); o.ai.dest = pl;
  o.mission = { id: 'tale-day', tale: 'day', title: `Stood over the pad at ${n.world}`, pay: Math.round(A.stageRate(S) * 60), dead: false, hp: D.hp || 1 };
  A.pilotFor(S, o); if (o.pilot) { o.pilot.cow = 0; o.pilot.breakAt = 0; } o.canBoost = false;
  for (let i = 0; i < 2; i++) { const e = A.spawnPatrol(S, 'reb', 'patrol', { at: { x: pl.x * 0.9 + 200 * i, y: pl.y * 0.9 - 150 * i }, frac: 0.3, solo: true }); e.taleRole = 'militia'; if (!i) e.speaker = who('harrow'); e.hailed = true; e.scanned = true; e.feud = o; e.feudT = S.t + 3600; e.war = false; e.law = false; }
  fx(S, { type: 'ownerHull', e: o, x: o.x, y: o.y, sys: n.sys, pad: true });
  if (hostileP) { S.encounter = { kind: 'boss', t0: S.t, id: o.id, phase: 1, owner: true }; fx(S, { type: 'encounter', kind: 'boss', e: o, x: o.x, y: o.y, owner: true }); }
  return o;
}
function b19pad(S, W, R) {
  const D = R.day, n = padNotice(S); if (!n) return;
  if (D.phase === 'in' && (S.stats.deaths || 0) > D.deaths0) { dayLost(S, n, 'beaten'); return; }
  if (D.phase === 'card') {
    if (R.open || S.hail || S.decision) return;
    const k = padStake(S, n), bits = [k.ships ? `${k.ships} ship${k.ships === 1 ? '' : 's'} in the hangar` : '', k.tons ? `${k.tons} tons in the warehouse` : ''].filter(Boolean);
    openCard(S, 'R5', { lines: [['teller', TEXT.R5.teller]], fill: { home: n.world, stake: bits.length ? `At stake: ${bits.join(' and ')}.` : 'The hangar and the warehouse are empty.' }, from: 'Teller', gov: null });
    return;
  }
  if (D.phase !== 'in') return;
  const here = S.sysId === n.sys, o = here ? ownerEnt(S) : null;
  if (here && S.mode === 'space') { const own = o || padHull(S, n, true); D.seen = true; D.hp = clamp(own.hull / own.hullMax, 0.05, 1); if (own.disabled) { A.killShip(S, own, S.ship); return; } }
  goFight(S, n.sys, `Standing over the pad at ${n.world}`);
  if (D.left <= 0) { if (here && S.mode === 'space' && o && D.ext < 240 && (S.fight || dist(o, S.ship) < 2600)) { D.left = 20; D.ext += 20; } else dayLost(S, n, 'late'); }
}
// The home pad is cleared: what stood in the hangar is gone, and the home moves to the nearest port that will have us.
function padCleared(S, n, why) {
  const st = S.story2, R = st.R; n.state = 'cleared'; fx(S, { type: 'cleared', world: n.world, planet: n.planet, sys: n.sys, pad: true }); ownerGoes(S); R.day.phase = 'over';
  for (const e of S.ents) if (e.taleRole === 'militia' && !e.dead) A.killShip(S, e, ownerEnt(S));
  if (!(S.home && S.home.planet === n.planet)) return;
  const lost = (S.hangar || []).filter(r => r.job.kind === 'idle' || r.job.laidUp); S.hangar = (S.hangar || []).filter(r => !lost.includes(r)); S.warehouse = {};
  for (const r of lost) { fx(S, { type: 'fleetReport', id: r.id, name: r.name, kind: 'idle', result: 'lost' }); S.stats.fleetLost = (S.stats.fleetLost || 0) + 1; }
  let to = null, bj = 99; for (const [sid, j] of hops(S, n.sys)) for (const p of S.gal.systems[sid].planets) if (p.inhabited && p.services && !p.closed && p.id !== n.planet && j < bj) { bj = j; to = p; }
  const from = n.planet; if (to) { S.home = { planet: to.id, sys: to.sys, name: to.name, since: S.day }; S._hd = null; }
  fx(S, { type: 'homeLost', from, to: to ? to.id : null, toName: to ? to.name : null, lost: lost.map(r => r.name) });
  A.logMsg(S, `${why === 'left' ? 'We kept clear.' : why === 'beaten' ? 'We were beaten over our own pad.' : 'We were not there in time.'} The pad at ${n.world} is cleared${lost.length ? `, and ${lost.length === 1 ? `${theName(lost[0].name)} with it` : `${lost.length} ships with it`}` : ''}. ${to ? `The home port is ${to.name} now.` : ''}`, 'story');
}
function pikeDies(S) { const W = S.story2.W; W.people.pike = { ...(W.people.pike || {}), alive: false, state: 'gone' }; const p = S.ents.find(e => e.taleRole === 'pike' && !e.dead); if (p) A.killShip(S, p, ownerEnt(S)); }
function dayClear(S, n, byPlayer, o) { // (the pad: keep clear)
  file(S, 'R5', 'leave', byPlayer, `The pad at ${n.world} cleared`, o && o.order); padCleared(S, n, 'left');
}
function dayLost(S, n, why) {
  const st = S.story2, W = st.W;
  if (n.pad) { for (const f of W.file) if (f.id === 'R5') f.note = `stood over the pad; ${why === 'beaten' ? 'beaten' : 'too late'}`; padCleared(S, n, why); return; }
  pikeDies(S); worldCleared(S, n);
  A.logMsg(S, why === 'beaten' ? `Reeve Pike's boat is lost covering the tow. ${n.world} is cleared.` : why === 'reached' ? `The white hull reached the pad at ${n.world}. Reeve Pike's boat was in its way. ${n.world} is cleared.` : why === 'unfired' ? `We were there, and we never fired. It crossed to the pad as if we were not. Reeve Pike went in alone. ${n.world} is cleared.` : `We were not there in time. Reeve Pike went in alone. ${n.world} is cleared.`, 'story');
  for (const f of W.file) if (f.id === '1.9') f.note = `went in; ${why === 'beaten' ? 'beaten' : why === 'reached' ? 'it reached the pad' : why === 'unfired' ? 'never fired' : 'too late'}; ${n.world} cleared`;
  dayPay(S, n, 'lost', why); done(S, '1.9'); afterDay(S);
}
function dayWon(S, n) {
  const st = S.story2, W = st.W, R = st.R;
  n.state = 'broken'; fx(S, { type: 'noticeBroken', world: n.world, planet: n.planet, sys: n.sys, pad: !!n.pad });
  if (n.pad) { for (const f of W.file) if (f.id === 'R5') f.note = 'stood over the pad; the white hull destroyed'; A.logMsg(S, `The white hull is destroyed over our own pad. NOTICE BROKEN: the home at ${n.world} stands.`, 'story'); for (const e of S.ents) if (e.taleRole === 'militia') { e.feud = null; e.ai.leave = true; } if (S.encounter && S.encounter.owner) S.encounter = null; R.day.phase = 'over'; return; }
  release(S, n);
  W.people.pike = { ...(W.people.pike || {}), alive: true, state: 'friend' };
  word(S, 'tol', 1); word(S, 'rha', 1); word(S, 'fed', -1);
  A.logMsg(S, `The white hull is destroyed. NOTICE BROKEN: ${n.world} stands, and the two boats on the pad have lifted.`, 'story');
  for (const f of W.file) if (f.id === '1.9') f.note = `went in; the white hull destroyed; ${n.world} stands`;
  for (const e of S.ents) { if (e.taleRole === 'pike' || e.taleRole === 'militia') { e.feud = null; e.ai.dest = A.planetById(S, n.planet); } if (e.squadron) e.ai.leave = true; }
  R.queue.push({ what: 'tolm', left: 30, sys: n.sys }, { what: 'imber', left: 60 });
  if (S.encounter && S.encounter.owner) S.encounter = null;
  dayPay(S, n, 'won'); done(S, '1.9'); afterDay(S);
}

// ---- 1.10 The vote, and the hangar (M5)
function holdRevolt(S, sid) { const ctl = S.control || (S.control = {}); ctl[sid] = { gov: 'fed', from: 'reb', until: S.t + 1e7, revolt: true }; S.gal.systems[sid].known = true; fx(S, { type: 'control', sys: sid, gov: 'fed', from: 'reb', taken: true, revolt: true }); }
function revolt(S) {
  const R = S.story2.R, g = S.gal, c = g.systems.filter(s => s.gov === 'reb' && !s.capital && !s.yard && s.planets.some(p => p.inhabited));
  c.sort((a, b) => ((b.border || []).includes('fed') ? 1 : 0) - ((a.border || []).includes('fed') ? 1 : 0) || a.id - b.id);
  R.revolt = { sys: c.slice(0, 2).map(s => s.id), back: {}, rep: { fed: S.rep.fed, reb: S.rep.reb } }; g.revolt = true;
  for (const sid of R.revolt.sys) holdRevolt(S, sid);
  A.logMsg(S, `The Colonial assembly has refused the Schedule, forty to nine. ${R.revolt.sys.length ? `${R.revolt.sys.map(i => g.systems[i].name).join(' and ')}: Held: Federation.` : ''} From now on a deed for the Colonies costs standing with the Federation, and the reverse.`, 'story');
  fx(S, { type: 'revolt', systems: R.revolt.sys.slice() });
}
function revoltTick(S, W, R) {
  const V = R.revolt; if (!V) return; S.gal.revolt = true;
  // militia raids where the borders meet: a held system may be taken back for a while, and is held again
  for (const sid of V.sys) { const c = S.control && S.control[sid]; if (c && c.revolt) { V.back[sid] = null; continue; } if (c) continue; if (V.back[sid] == null) { V.back[sid] = R.clock + 300; A.logMsg(S, `Militia boats have driven the squadron out of ${S.gal.systems[sid].name}. It will not last.`, 'event'); } else if (R.clock >= V.back[sid]) { V.back[sid] = null; holdRevolt(S, sid); } }
  const f = S.rep.fed, r = S.rep.reb; if (r - V.rep.reb > 0.2) A.repAdd(S, 'fed', -(r - V.rep.reb) * TUNE.revoltCost); if (f - V.rep.fed > 0.2) A.repAdd(S, 'reb', -(f - V.rep.fed) * TUNE.revoltCost);
  V.rep = { fed: S.rep.fed, reb: S.rep.reb };
}
// Where a bar beat may open (1.10, 1.11): a bar of its own kind after `after`, any bar a while later, then any port, and at last a hail
// in space, so that a captain who never sets down at a bar (a hunter on long patrols) still meets the chapter. 'bar' | 'port' | 'hail' | null.
function barWhere(S, R, since, after, kind) {
  if (R.cool > 0 || R.open || S.hail || S.decision) return null; const pl = S.mode === 'docked' ? S.dockedAt : null;
  if (pl && pl.services && pl.services.bar && ((pl.gov === kind && since > after) || since > after + TUNE.anyBar)) return 'bar';
  if (pl && pl.inhabited && pl.services && since > after + TUNE.anyBar + TUNE.anyPort) return 'port';
  if (S.mode === 'space' && !S.fight && S.ap.phase !== 'jumping' && since > after + TUNE.anyBar + TUNE.anyPort + TUNE.anyHail) return 'hail';
  return null;
}
function b110(S, W, R) {
  if (W.beats['1.10'] || !S.home) return; const at = barWhere(S, R, R.clock - R.dayEnd, TUNE.voteAfter, 'reb'); if (!at) return;
  if (!R.revolt) revolt(S);
  if (at === 'hail') openCard(S, '1.10', { lines: [['harrow', TEXT['1.10'].harrow]], fill: { home: S.home.name }, from: 'Captain Harrow', gov: 'reb', via: 'hail' }); // (on the channel there is no stew)
  else openCard(S, '1.10', { lines: [['hobbs', TEXT['1.10'].hobbs], ['harrow', TEXT['1.10'].harrow]], lead: 1, fill: { home: S.home.name }, gov: 'reb' });
}
function servePad(S) {
  const R = S.story2.R, h = S.home; R.padAt = null; if (!h || S.story2.W.stripe) return;
  const n = { planet: h.planet, sys: h.sys, world: h.name, pad: true, home: true, unit: 'ships', t0: S.t, clock0: R.clock, total: TUNE.padLen, left: TUNE.padLen, due: S.t + TUNE.padLen, n: 0, stake: { ships: 0, tons: 0 }, lifted: 0, state: 'served', days: Math.ceil(TUNE.padLen / TUNE.noticeDay) };
  R.notices.push(n); padStake(S, n); h.freeMove = 'militia';
  A.logMsg(S, `A Notice has been served on our pad at ${h.name}: ${n.days} days. Captain Harrow did say. She has also said her boats will fly our ships and stores to any port that will have us, for nothing, if we move before the date.`, 'story');
  fx(S, { type: 'notice', world: n.world, planet: n.planet, sys: n.sys, until: n.due, n: n.n, stake: { ...n.stake }, pad: true });
}
// What a Notice on the pad puts at stake: the ships standing in the hangar and the tons in the warehouse (n is the ship count, never people).
function padStake(S, n) { const live = n.state === 'served' || n.state === 'due'; if (!live) return n.stake; const here = !!(S.home && S.home.planet === n.planet); n.stake = { ships: here ? (S.hangar || []).filter(r => r.job.kind === 'idle' || r.job.laidUp).length : 0, tons: here ? Math.round(Object.values(S.warehouse || {}).reduce((a, c) => a + c.tons, 0)) : 0 }; n.n = n.stake.ships; return n.stake; }
// While a Notice stands on the home pad the militia moves the home for nothing: S.home.freeMove = 'militia' (for the sim's homeMove to honour), and moveHome() below does it outright.
function padTick(S, W, R) {
  if (R.padAt != null && R.clock >= R.padAt && !padNotice(S)) servePad(S);
  const p = padNotice(S), h = S.home; if (!p) return;
  const live = (p.state === 'served' || p.state === 'due') && !!h && h.planet === p.planet;
  if (h) { if (live) h.freeMove = 'militia'; else if (h.freeMove) delete h.freeMove; }
  padStake(S, p); noticeTick(S, p);
}
const moveWhy = S => { const st = S.story2, p = st && padNotice(S), pl = S.mode === 'docked' ? S.dockedAt : null, h = S.home; return !p || !(p.state === 'served' || p.state === 'due') || !h || h.planet !== p.planet ? 'No Notice stands on the home pad' : !pl ? 'Dock at the port you are moving to' : !pl.inhabited || !pl.services ? 'Nobody lives here' : pl.id === h.planet ? 'This is the pad under Notice' : pl.closed ? 'This port is closed to you' : ''; };
// Move the home to the port we are docked at, free, under the militia's escort (act.taleMove). Only while a Notice stands on the home pad.
export function moveHome(S) {
  const st = S.story2; if (!st || !A) return false; const why = moveWhy(S); if (why) { fx(S, { type: 'refused', what: 'taleMove', why }); return false; }
  const pl = S.dockedAt, old = S.home; S.home = { planet: pl.id, sys: pl.sys, name: pl.name, since: S.day, lentTo: old.lentTo || null }; S._hd = null;
  fx(S, { type: 'homeMoved', planet: pl.id, sys: pl.sys, name: pl.name, fee: 0, by: 'militia' });
  A.logMsg(S, `${pl.name} is the home port now. Captain Harrow's boats flew the hangar and the warehouse across, and took nothing for it.`, 'story');
  file(S, 'R5m', 'moved', true, `Home moved to ${pl.name} under the militia's escort`); return true;
}
// ---- 1.11 The stripe (M6)
function b111(S, W, R) {
  if (W.beats['1.11'] || !W.beats['1.10']) return; const at = barWhere(S, R, R.clock - R.t110, TUNE.stripeAfter, 'none'); if (!at) return;
  const carried = W.m.M1 === 'carry' && R.rolls === 'delivered';
  openCard(S, '1.11', { lines: [['sorn', (carried ? TEXT['1.11'].carried + ' ' : '') + TEXT['1.11'].sorn]], ...(at === 'hail' ? { from: 'Corvin Sorn', via: 'hail' } : {}) });
}
// ---- 1.12 The picket: whoever you crossed is sitting on the Gate
const tollFor = S => Math.max(100, Math.round(Math.min(S.credits * TUNE.tollShare, A.stageRate(S) * TUNE.tollSecs)));
function postPicket(S) {
  const st = S.story2, W = st.W, R = st.R, m = W.m, whoIs = W.stripe ? 'harrow' : (m.M3 === 'kit' || m.M4 === 'in' || m.M5 === 'open' || m.M2 === 'papers') ? 'bale' : 'nox';
  R.picket = { who: whoIs, state: 'posted', hp: 1, losses: 0, t: R.clock }; S.gal.systems[R.edge].known = true;
  say(S, 'teller', `${whoIs === 'bale' ? 'Commander Bale\'s frigate' : whoIs === 'harrow' ? 'A militia picket under Captain Harrow' : 'Grandmother Nox\'s dreadnought'} is sitting on the Far Gate at ${S.gal.systems[R.edge].name}. Nothing goes up until that is settled.`);
  fx(S, { type: 'picket', sys: R.edge, who: whoIs, speaker: who(whoIs) });
}
const PICKET = { bale: { type: 'frigate', gov: 'fed', name: 'Third Squadron' }, harrow: { type: 'sentinel', gov: 'reb', name: 'Militia picket' }, nox: { type: 'warlord', gov: 'pir', name: 'Sudden Inheritance' } };
function picketShip(S, P) {
  const R = S.story2.R, G = R.gate, d = PICKET[P.who], k = Math.max(0.05, A.fleetRef(S) * TUNE.picketSize * Math.pow(TUNE.picketEase, P.losses) / A.npcPower(d.type));
  const e = A.spawnNpc(S, d.type, { gov: d.gov, role: 'picket', team: 'trader', scale: { hp: k, dmg: k }, at: { x: G.x * 0.86, y: G.y * 0.86 }, name: d.name });
  e.picket = true; e.speaker = who(P.who); e.hailed = true; e.scanned = true; e.law = false; e.war = false; e.occupier = true; e.bounty = 0; e.hull = e.hullMax * clamp(P.hp || 1, 0.05, 1); e.ai.dest = { x: G.x * 0.8, y: G.y * 0.8 };
  if (P.state === 'fight') picketFight(S, e);
  return e;
}
function picketFight(S, e) {
  e.hostileP = true; e.provoked = true; if (!e.mission) e.mission = { id: 'tale-picket', tale: 'picket', title: 'The picket on the Far Gate', pay: Math.round(A.stageRate(S) * 120), dead: false, hp: 1 };
  A.pilotFor(S, e); if (e.pilot) { e.pilot.cow = 0; e.pilot.breakAt = 0; }
  S.encounter = { kind: 'boss', t0: S.t, id: e.id, phase: 1, picket: true }; fx(S, { type: 'encounter', kind: 'boss', e, x: e.x, y: e.y, picket: true });
}
function b112(S, W, R) {
  if (W.beats['1.12']) return; const P = R.picket;
  if (!P) { if (W.beats['1.10'] && W.beats['1.11'] && R.clock - R.t111 > TUNE.picketAfter) postPicket(S); return; }
  if (S.mode === 'docked') P.asked = false;
  if (P.state === 'fight') goFight(S, R.edge, 'Going up through the picket');
  if (S.sysId !== R.edge || S.mode !== 'space') return;
  let e = S.ents.find(x => x.picket && !x.dead); if (!e) { e = picketShip(S, P); P.asked = false; }
  if (P.state === 'fight') { P.hp = clamp(e.hull / e.hullMax, 0.05, 1); if (e.disabled) A.killShip(S, e, S.ship); return; }
  if (P.asked || S.fight || R.open || S.hail) return;
  if (P.who === 'nox') { const amount = tollFor(S); P.toll = amount; if (openCard(S, '1.12n', { lines: [['nox', TEXT['1.12'].nox]], fill: { amount: A.fmt(amount) }, amount, keep: { amount }, ent: e, from: 'Sudden Inheritance', gov: 'pir', via: 'hail' })) P.asked = true; }
  else if (openCard(S, '1.12', { lines: [[P.who, TEXT['1.12'][P.who]]], ent: e, from: PICKET[P.who].name, via: 'hail' })) P.asked = true;
}
function picketBeat(S) { const P = S.story2.R.picket; P.losses++; P.state = 'posted'; P.asked = true; for (const e of S.ents) if (e.picket) { e.hostileP = false; e.yielded = false; e.mission = null; e.picket = false; e.ai.leave = true; } /* she is relieved: the next one on station is the lighter */ A.logMsg(S, 'Beaten off the Far Gate. The picket is still there; it will be a little easier next time.', 'story'); }
function picketDone(S, how) {
  const st = S.story2, W = st.W, R = st.R, P = R.picket; if (!P || P.state === 'gone') return; P.state = 'gone';
  for (const e of S.ents) if (e.picket && !e.dead) { e.hostileP = false; e.mission = null; e.ai.leave = true; }
  if (S.encounter && S.encounter.picket) S.encounter = null;
  for (const f of W.file) if (f.id === '1.12' || f.id === '1.12n') f.note = `${f.note}; ${how}`;
  W.beats['1.12'] = 'done'; fx(S, { type: 'picketEnd', who: P.who, how });
  if (!R.complete) { R.complete = true; A.logMsg(S, 'The Far Gate stands open to the launch: you may go up when you are ready.', 'story'); } // (the chapter's Legacy Stars were paid on the day: dayPay)
}
// ---- Chapter two's groundwork (2.1): the Reach starts from W. Arriving by launch on an Office pad, Prynne for the log, and a first
// home by the first loyalty (M2): a farm pad on Colonial ground, a licensed Federation berth, a mortgaged free-port berth, or under
// the stripe a berth nobody else may use. No beats follow yet, so the Gate here is still the old road's (gateRule kind 'old').
function homeOffer(S) {
  const W = S.story2.W, g = S.gal, start = g.systems[g.start], H = hops(S, g.start), kind = W.stripe ? 'stripe' : W.m.M2 === 'papers' ? 'papers' : W.m.M2 === 'endorse' ? 'endorse' : 'none';
  const near = ok => { let best = null, bj = 99; for (const s of g.systems) { const j = H.get(s.id); if (j == null || !ok(s)) continue; for (const p of s.planets) if (p.inhabited && p.services && !p.closed && (j < bj || (j === bj && best && p.id < best.id))) { best = p; bj = j; } } return best; };
  const here = S.home ? A.planetById(S, S.home.planet) : start.planets.find(p => p.inhabited);
  const pl = kind === 'endorse' ? here : kind === 'papers' ? near(s => s.gov === 'reb') : near(s => s.gov === 'none' && s.danger < 0.6) || near(s => s.gov === 'none') || near(s => s.gov !== 'fed' && s.gov !== 'pir' && s.id !== g.start);
  if (!pl) return null;
  const fee = kind === 'none' ? Math.round(A.stageRate(S) * 600 / 100) * 100 : 0;
  const L = { papers: ['Take the farm pad', 'The home moves to Colonial ground, free. Their price at their pads.', 'farm'], endorse: ['Take the licensed berth', 'The home stays here, licensed by the Federation. The licence can be revoked.', 'licensed'],
    stripe: ['Take the kept berth', 'The home moves to a berth held for striped carriers, free.', 'kept'], none: ['Take the mortgaged berth', `The home moves to a free port. ${A.fmt(Math.round(fee * TUNE.advanceK))} goes on the account, repaid at 15% of what you earn.`, 'mortgaged'] }[kind];
  return { kind, planet: pl.id, sys: pl.sys, name: pl.name, fee, label: L[0], blurb: L[1], home: L[2] };
}
function arrivalTick(S, W, R) {
  const a = R.arr; if (!a || S.t < (S.crossingT || 0) - 2.5) return; // (as the crossing ends, while she is still on the pad)
  if (a.stage === 'pad') {
    a.stage = 'prynne'; a.ringed = S.gal.systems.filter(s => !s.capital && s.id !== S.gal.start && hashStr('ring' + S.seed + ':' + s.id) % 3 === 0).map(s => s.id);
    const t = fill(S, TEXT['2.1'].pad, { home: S.home ? S.home.name : '', hull: SHIPS[S.ship.type].name, aHull: an(SHIPS[S.ship.type].name) }); say(S, 'teller', t); beatFx(S, '2.1', 'teller', t);
    { const w = fameWord(S, 'fed'); if (TEXT.fame.arrive[w]) { const f = fill(S, TEXT.fame.arrive[w]); say(S, 'teller', f); fx(S, { type: 'rumour', word: w, planet: S.home ? S.home.planet : null, text: f, arrival: true }); R.fame = w; } }
    if (W.stripe) fx(S, { type: 'stripe', on: true }); fx(S, { type: 'chartRinged', systems: a.ringed.slice() });
    return;
  }
  if (R.open || S.hail || S.decision) return;
  if (a.stage === 'prynne') { if (S.mode === 'docked') openCard(S, '2.1', { lines: [['prynne', TEXT['2.1'].prynne]], gov: 'fed' }); return; } // (on a pad: this one, or the first she sets down on)
  if (a.stage === 'home') {
    if (S.mode !== 'docked') return; const offer = a.offer || (a.offer = homeOffer(S)); if (!offer) { a.stage = 'done'; a.home = 'office'; W.m.H2 = 'office'; return; }
    openCard(S, '2.1h', { lines: [['teller', TEXT['2.1'][offer.kind]]], fill: { place: offer.name, fee: A.fmt(Math.round(offer.fee * TUNE.advanceK)) }, offer, keep: { offer }, gov: null });
  }
}
// ---- Chapter two, "Held Ground" (docs/STORY_V2.md 3b), its first beats. The ringed third of the chart is held ground: the
// Federation's hold on every ringed system, and a Notice running on some of its worlds (any world: R.notices holds several, each
// with n.ch2), and each comes to its last day with a choice (below). And if the Kessin have cause
// (W.word.kes ≤ −1: the price of the lift, shown), every Kessin-clerked port closes to us by regulation at the first dock (2.2),
// in every nation at once; a fine at a port office reopens one (payFine, act.taleFine). The chapter is only begun
// (CHAPTERS[2].partial), so its Gate is still the old road's.
// Held ground, worked (R4-7). Each held world's Notice comes to its last day with a card: send word ahead, fly the lift, stand at
// the day, or leave it. Each ends differently: word gets some off in their own boats; the lift takes more off in our hold, at
// fares, and the squadron notes it; standing fights the white hull when it comes, and a win breaks the Notice; leaving it, the
// world is cleared. As one resolves the next is served on another ringed world, so a card comes about every TUNE.heldStep.
function serveHeld(S, R, pl, len) {
  const n = { planet: pl.id, sys: pl.sys, world: pl.name, ch2: true, t0: S.t, clock0: R.clock, total: len, left: len, due: S.t + len, n: Math.max(1, pl.pop || 1) * 400 + (hashStr('roll' + S.seed + ':' + pl.id) % 400), lifted: 0, home: false, state: 'served', days: Math.ceil(len / TUNE.noticeDay), held: 'fed', asked: false, plan: null };
  R.notices.push(n); S.notices = R.notices; hold(S, n); fx(S, { type: 'notice', world: n.world, planet: n.planet, sys: n.sys, until: n.due, n: n.n, ch: 2 }); return n;
}
function heldWorlds(S, R) { // the ringed ground's worlds not yet served, in a fixed order for this galaxy
  const C = R.ch2, g = S.gal, home = S.home ? S.home.planet : null, used = new Set(R.notices.map(n => n.planet)), out = [];
  for (const sid of C.systems) for (const p of g.systems[sid].planets) if (p.inhabited && p.services && !p.cleared && p.id !== home && !used.has(p.id)) out.push(p);
  return out.sort((a, b) => (hashStr('held' + S.seed + ':' + a.id) % 997) - (hashStr('held' + S.seed + ':' + b.id) % 997) || a.id - b.id);
}
function heldGround(S, W, R) {
  const C = R.ch2, g = S.gal, ctl = S.control || (S.control = {}); C.held = true; C.systems = (R.arr && R.arr.ringed ? R.arr.ringed : []).filter(sid => g.systems[sid] && g.systems[sid].gov !== 'pir');
  const first = []; for (const sid of C.systems) { const ps = heldWorlds(S, R).filter(p => p.sys === sid).sort((a, b) => (b.pop || 0) - (a.pop || 0) || a.id - b.id); if (ps.length) first.push(ps[0]); }
  first.sort((a, b) => (hashStr('held' + S.seed + ':' + a.id) % 997) - (hashStr('held' + S.seed + ':' + b.id) % 997) || a.id - b.id);
  const k = Math.min(TUNE.heldNotices, first.length); for (let i = 0; i < k; i++) serveHeld(S, R, first[i], TUNE.heldFirst + i * TUNE.heldStep);
  for (const sid of C.systems) { const s = g.systems[sid]; if (s.gov === 'fed' || ctl[sid]) continue; ctl[sid] = { gov: 'fed', from: s.gov, until: S.t + 1e7, held: true }; fx(S, { type: 'control', sys: sid, gov: 'fed', from: s.gov, taken: true, held: true }); }
  if (C.systems.length) { const f = R.notices.find(n => n.ch2); say(S, 'teller', fill(S, TEXT['2.2'].held, { systems: C.systems.length, k, first: f ? f.world : '', mins: f ? Math.round(f.left / 60) : 0 })); }
}
// How far the captain's name has run ahead of her (act.renown: 'unknown' | 'known' | 'famed' | 'legend'), for the story's light touches.
const FAME = ['unknown', 'known', 'famed', 'legend'];
const rankName = S => { try { return (A.act && A.act.rank && A.act.rank(S).name) || 'captain'; } catch (err) { return 'captain'; } };
// A rumour ahead of us, once a Reach for each step the name has risen, at the first port after it (fx rumour { word, planet, text }).
function rumour(S, pl) {
  const st = S.story2, R = st.R, w = fameWord(S, pl.gov || 'none'), i = FAME.indexOf(w); if (i <= FAME.indexOf(R.fame || 'unknown')) return; R.fame = w;
  const day = (st.W.days[st.W.days.length - 1] || {}).world, pool = TEXT.fame.rumour[w].filter(t => day || !t.includes('{day}'));
  const t = fill(S, pick(S, pool), { planet: pl.name, rank: rankName(S).toLowerCase(), aHull: an(SHIPS[S.ship.type].name), day: day || '' }); say(S, 'teller', t); fx(S, { type: 'rumour', word: w, planet: pl.id, text: t });
}
export function fameWord(S, gov) { try { const r = A && A.act && typeof A.act.renown === 'function' ? A.act.renown(S, gov) : null; return (r && r.word) || 'unknown'; } catch (err) { return 'unknown'; } }
const pick = (S, a) => a[Math.floor(rnd(S) * a.length) % a.length];
const heldFill = (S, n, t, extra = {}) => fill(S, t, { world: n.world, n: n.n.toLocaleString('en-US'), lifted: n.lifted.toLocaleString('en-US'), left: Math.max(0, n.n - n.lifted).toLocaleString('en-US'), mins: Math.max(1, Math.round(Math.max(0, n.left) / 60)), ...extra });
// Who brings word of a held world's last day: those of chapter two's people who are in this Reach (Kit only if she came up in the launch).
function heldSpeaker(S, n) {
  const W = S.story2.W, ks = ['cotter', 'yarrow', 'loam', 'pax', 'stile', 'lark', ...(W.carry.some(c => c.what === 'kit') && !(W.people.kit && W.people.kit.alive === false) ? ['kit'] : [])];
  const C = S.story2.R.ch2, last = C.lastSpk || null, cands = ks.filter(k => k !== last); const k = pick(S, cands); C.lastSpk = k; return k;
}
function heldTick(S, W, R) {
  const C = R.ch2, gap = C.lastT == null ? 1 : S.t - C.lastT; C.lastT = S.t;
  for (const n of R.notices.slice()) {
    if (!n.ch2 || n.state !== 'served') continue;
    if (gap > 5) { const floor = n.total * 0.1; if (n.left > floor) n.left = Math.max(floor, n.left - gap); } else n.left -= gap; // (rule 3: away, a Notice stops at a tenth)
    n.due = S.t + n.left; hold(S, n);
    const d = Math.max(0, Math.ceil(n.left / TUNE.noticeDay)); if (d < n.days) { n.days = d; fx(S, { type: 'noticeDay', world: n.world, planet: n.planet, days: d, ch: 2 }); }
    if (!n.asked && n.left <= TUNE.heldWarn && !R.open && !S.hail && !S.decision) heldCard(S, n);
    if (n.left <= 0) heldDate(S, W, R, n);
  }
  heldFight(S, W, R);
  // the next Notice, on another ringed world, a step after the last one due
  const live = R.notices.filter(n => n.ch2 && (n.state === 'served' || n.state === 'due'));
  if (C.held && live.length < TUNE.heldNotices) { const pl = heldWorlds(S, R)[0]; if (pl) { const last = Math.max(S.t, ...live.map(n => n.due)); serveHeld(S, R, pl, Math.max(TUNE.heldStep, last - S.t + TUNE.heldStep)); } }
}
function heldCard(S, n) {
  const k = heldSpeaker(S, n), W = S.story2.W, C = S.story2.R.ch2, asks = TEXT.held.ask[k] || TEXT.held.ask.pax, said = C.said || (C.said = {}), i = (said[k] = (said[k] ?? -1) + 1) % asks.length;
  const line = heldFill(S, n, asks[i]), closed = C.closed || (C.closed = {});
  const tail = fameWord(S, 'reb') !== 'unknown' && W.m.M4 === 'in' && !closed[k] && TEXT.held.close[k] ? (closed[k] = 1, ' ' + TEXT.held.close[k]) : ''; // (their own, once a Reach)
  const keep = { planet: n.planet, world: n.world, warn: Math.round(n.n * TUNE.heldWarnLift), lift: Math.round(n.n * TUNE.heldLift) };
  if (openCard(S, 'R5h', { lines: [[k, line + tail]], from: who(k).name, gov: null, keep, ...keep })) { n.asked = true; fx(S, { type: 'heldAsk', world: n.world, planet: n.planet, sys: n.sys, speaker: who(k), left: Math.round(n.left) }); }
}
function heldAnswer(S, opt, by, o) {
  const st = S.story2, R = st.R, C = R.ch2, c = (o && o.ctx) || {}, n = R.notices.find(x => x.ch2 && x.planet === c.planet); delete R.slips.R5h; if (!n) return;
  n.plan = opt; file(S, 'R5h', opt, by, `The Notice on ${n.world}`, o && o.order); delete R.slips.R5h;
  if (opt === 'warn') { const got = Math.min(n.n - n.lifted, Math.round(n.n * TUNE.heldWarnLift)); n.lifted += got; A.repAdd(S, 'reb', 3); A.repAdd(S, 'fed', -3); fx(S, { type: 'noticeLifted', world: n.world, planet: n.planet, lifted: n.lifted, n: n.n, ch: 2 }); say(S, 'teller', heldFill(S, n, pick(S, TEXT.held.warn), { got: got.toLocaleString('en-US') })); }
  else if (opt === 'lift') { const from = S.dockedAt, j = from ? jumpsTo(S, from.sys, n.sys) : 3, trip = A.tripTime(S, Math.max(1, j)), m = { id: `tale-held-${n.planet}`, tale: 'held', type: 'cargo', title: `The lift off ${n.world}`, blurb: 'Held ground: off the pad before the date', from: from ? from.id : (S.home ? S.home.planet : n.planet), gov: null, dest: n.planet, destSys: n.sys, jumps: j, tons: 0, pay: Math.round(A.stageRate(S) * trip * TUNE.farePay * 0.5), rush: true, soft: false, due: Math.max(60, Math.round(n.left - 5)) };
    takeJob(S, m); C.lift = { planet: n.planet, id: m.id }; A.logMsg(S, `Flying the lift for ${n.world}: off the pad before the date, ${Math.round(n.left / 60)} minutes.`, 'story'); }
  else if (opt === 'stand') A.logMsg(S, `We will stand at ${n.world} when the white hull comes. ${Math.max(1, Math.round(n.left / 60))} minutes.`, 'story');
  else A.logMsg(S, by ? `We leave ${n.world} to its date.` : `Teller: The Notice on ${n.world} is not ours to answer under the orders I have. We are keeping to our work.`, 'story');
  fx(S, { type: 'heldPlan', world: n.world, planet: n.planet, plan: opt });
}
// The date: a stand becomes a fight; anything else, the world is cleared (what was lifted, lifted).
function heldDate(S, W, R, n) {
  n.left = 0; const C = R.ch2;
  if (R.open && R.open.beat === 'R5h' && R.open.ctx && R.open.ctx.planet === n.planet) { R.wait.R5h = 0; if (!answer(S, 'R5h', 'leave', false)) { R.open = null; heldAnswer(S, 'leave', false, { ctx: { planet: n.planet } }); } }
  if (n.plan === 'stand' && !C.fight) { n.state = 'due'; C.fight = { planet: n.planet, left: TUNE.standWindow, hp: 1, fight: 'answering', size: null, pace: null, def0: S.stats.defeats || 0, deaths0: S.stats.deaths || 0 }; say(S, 'teller', heldFill(S, n, 'The Notice on {world} has run out. One white hull has come down the Far Gate for it. We said we would stand.')); return; }
  heldCleared(S, n);
}
function heldCleared(S, n) {
  const C = S.story2.R.ch2; n.state = 'cleared'; release(S, n); dark(S, A.planetById(S, n.planet));
  if (C.lift && C.lift.planet === n.planet) { const m = S.missions.find(x => x.id === C.lift.id); if (m) A.act.abandon(S, m); C.lift = null; }
  fx(S, { type: 'cleared', world: n.world, planet: n.planet, sys: n.sys, ch: 2 });
  say(S, 'teller', heldFill(S, n, pick(S, n.lifted > 0 ? TEXT.held.clearedSome : TEXT.held.cleared)));
}
function heldStandHull(S, F, n) {
  let o = S.ents.find(e => e.heldStand === n.planet && !e.dead); if (o) return o;
  const type = 'frigate', k = Math.max(0.05, A.fleetRef(S) * TUNE.ownerSize / A.npcPower(type));
  o = A.spawnNpc(S, type, { gov: 'none', role: 'own', team: 'trader', scale: { hp: k, dmg: k * TUNE.dayGuns }, byJump: true, name: 'White hull' }); daySize(S, F, o);
  o.owner = true; o.heldStand = n.planet; o.gov2 = 'own'; o.hailed = true; o.scanned = true; o.law = false; o.war = false; o.provoked = true; o.hostileP = true; o.bounty = 0; o.noLoot = true; o.speaker = null; o.occupier = true; o.canBoost = false;
  o.hull = o.hullMax * clamp(F.hp || 1, 0.05, 1); o.ai.dest = A.planetById(S, n.planet); o.rage = o.dayRage || 1;
  o.mission = { id: 'tale-held-stand', tale: 'held', title: `Stood at ${n.world}`, pay: Math.round(A.stageRate(S) * 120), dead: false, hp: F.hp || 1 };
  A.pilotFor(S, o); if (o.pilot) { o.pilot.cow = 0; o.pilot.breakAt = 0; }
  S.encounter = { kind: 'boss', t0: S.t, id: o.id, phase: 1, owner: true, day: 'answering' }; fx(S, { type: 'encounter', kind: 'boss', e: o, x: o.x, y: o.y, owner: true }); fx(S, { type: 'ownerHull', e: o, x: o.x, y: o.y, sys: n.sys, held: true });
  return o;
}
function heldFight(S, W, R) {
  const C = R.ch2, F = C.fight; if (!F) return; const n = R.notices.find(x => x.ch2 && x.planet === F.planet); if (!n) { C.fight = null; return; }
  if ((S.stats.defeats || 0) > F.def0 || (S.stats.deaths || 0) > F.deaths0) { heldLost(S, n, 'beaten'); return; }
  F.left -= 1; goFight(S, n.sys, `Standing at ${n.world}`);
  if (S.sysId === n.sys && S.mode === 'space') { const o = heldStandHull(S, F, n); holdShield(o); F.hp = clamp(o.hull / o.hullMax, 0.05, 1); if (o.disabled) { A.killShip(S, o, S.ship); return; } dayPace(S, F, o);
    if (!S.manual && S.ship.hull > S.ship.hullMax * TUNE.dayStand) { S.ap.standT = Math.max(S.ap.standT || 0, S.t + 2); if (S.ap.flee) S.ap.flee = false; } }
  if (F.left <= 0) heldLost(S, n, 'late');
}
function heldWon(S, n) {
  const st = S.story2, W = st.W, C = st.R.ch2; C.fight = null; n.state = 'broken'; release(S, n);
  fx(S, { type: 'noticeBroken', world: n.world, planet: n.planet, sys: n.sys, ch: 2 }); if (S.encounter && S.encounter.owner) S.encounter = null;
  A.repAdd(S, 'reb', 10); A.repAdd(S, 'fed', -10); if (!C.broke) { C.broke = 1; word(S, 'reb', 1); } else C.broke++;
  for (const f of W.file) if (f.id === 'R5h' && f.note === `The Notice on ${n.world}`) f.note += '; stood, and the Notice is broken';
  say(S, 'teller', heldFill(S, n, pick(S, TEXT.held.broken)));
}
function heldLost(S, n, why) {
  const st = S.story2, W = st.W, C = st.R.ch2; C.fight = null; for (const e of S.ents) if (e.heldStand === n.planet && !e.dead) { e.hostileP = false; e.mission = null; e.ai.leave = true; } if (S.encounter && S.encounter.owner) S.encounter = null;
  for (const f of W.file) if (f.id === 'R5h' && f.note === `The Notice on ${n.world}`) f.note += why === 'beaten' ? '; stood, and was beaten' : '; stood, too late';
  say(S, 'teller', heldFill(S, n, pick(S, why === 'beaten' ? TEXT.held.lostBeaten : TEXT.held.lostLate))); heldCleared(S, n);
}
function heldLifted(S, n) { // the lift made the pad before the date
  const C = S.story2.R.ch2; C.lift = null; if (n.state !== 'served') return;
  const got = Math.min(n.n - n.lifted, Math.round(n.n * TUNE.heldLift)); n.lifted += got; A.repAdd(S, 'reb', 6); A.repAdd(S, 'fed', -8);
  fx(S, { type: 'noticeLifted', world: n.world, planet: n.planet, lifted: n.lifted, n: n.n, ch: 2 }); say(S, 'teller', heldFill(S, n, pick(S, TEXT.held.lift), { got: got.toLocaleString('en-US') }));
}
// Chapter two reads the sim's events itself (the chapter-one reader, onFx, is for an active chapter): a stand's white hull
// destroyed, a lift delivered, a beating.
function scanCh2(S) {
  const R = S.story2.R, C = R.ch2; if (!C) return;
  for (let i = S.fx.length - 1; i >= 0 && !S.fx[i]._t2; i--) {
    const f = S.fx[i]; f._t2 = 1;
    if (f.type === 'explode' && f.target && f.target.heldStand != null && C.fight && f.target.heldStand === C.fight.planet) { const n = R.notices.find(x => x.ch2 && x.planet === C.fight.planet); if (n) heldWon(S, n); }
    else if (f.type === 'docked') { const p0 = A.planetById(S, f.planet); if (p0 && p0.inhabited) rumour(S, p0); }
    else if (f.type === 'job' && f.what === 'completed' && C.lift && f.mission === C.lift.id) { const n = R.notices.find(x => x.ch2 && x.planet === C.lift.planet); if (n) heldLifted(S, n); }
  }
}
// 2.2 Closed by regulation. Kessin-clerked: every port of the Concord, and one port in four of every other nation's (never a capital, a pirate haven or the home).
export function kesClerked(S) {
  const g = S.gal, home = S.home ? S.home.planet : null, out = [];
  for (const s of g.systems) for (const p of s.planets) { if (!p.inhabited || !p.services || p.cleared || p.id === home || s.gov === 'pir') continue; if (s.gov === 'kes' || (!s.capital && hashStr('clerk' + S.seed + ':' + p.id) % 4 === 0)) out.push(p.id); }
  return out;
}
const regFine = S => Math.max(100, Math.round(A.stageRate(S) * TUNE.regFine / 50) * 50);
function b22(S, W, R) {
  if (W.beats['2.2'] || !W.beats['2.1'] || (R.arr && R.arr.stage !== 'done')) return;
  if ((W.word.kes || 0) > -1) { W.beats['2.2'] = 'absent'; return; } // (the Concord has nothing against us: nothing happens, and nothing is said)
  if (S.mode !== 'docked' || !S.dockedAt || !S.dockedAt.inhabited || R.open || S.hail || S.decision) return;
  const pl = S.dockedAt; openCard(S, '2.2', { lines: [['kesclerk', TEXT['2.2'].clerk]], from: `Port office, ${pl.name}`, gov: 'kes', via: 'decision' });
}
function regKeep(S, R) { // a regulation is kept to the letter: the sim's own reckoning of who is closed is redone often, so it is said again every second
  const G = R.ch2 && R.ch2.reg; if (!G) return;
  for (const id of G.planets) { const p = A.planetById(S, id); if (p && p.inhabited) { p.closed = true; p.regClosed = true; } }
}
// Pay the fine that reopens one port closed by regulation (act.taleFine). From anywhere: it is paid to the Concord, not the port.
export function payFine(S, id) {
  const st = S.story2, G = st && st.R.ch2 && st.R.ch2.reg; if (!G || !A) return false;
  const k = G.planets.findIndex(x => x === id || String(x) === String(id)); if (k < 0) { fx(S, { type: 'refused', what: 'taleFine', why: 'That port is not closed by regulation' }); return false; }
  const fine = regFine(S); if (S.credits < fine) { fx(S, { type: 'refused', what: 'taleFine', why: 'Not enough credits' }); return false; }
  const p = A.planetById(S, G.planets[k]); G.planets.splice(k, 1); A.earn(S, -fine, 'fines'); G.paid = (G.paid || 0) + fine; if (p) { p.closed = false; p.regClosed = false; }
  fx(S, { type: 'regulation', planets: [p ? p.id : id], on: false, fine }); A.logMsg(S, `Paid the Concord ${A.fmt(fine)}. ${p ? p.name : 'The port'} is open to us again.`, 'rep');
  file(S, '2.2f', 'fined', true, `Fine paid: ${p ? p.name : id}`); return true;
}
function ch2Tick(S, W, R) {
  const C = R.ch2; if (!C) return;
  if (!C.held && R.arr && R.arr.ringed && R.arr.stage !== 'pad') heldGround(S, W, R);
  if (C.held) heldTick(S, W, R);
  regKeep(S, R); b22(S, W, R);
}
// ---- 1.13 What goes in the launch (M7): asked when the captain goes to cross, never by a clock
function launchOptions(S) { const W = S.story2.W, n = notice(S), out = []; if (W.people.kit && W.people.kit.alive !== false && W.m.M3 === 'kit') out.push('kit'); if (n && (n.state === 'broken' || n.lifted > 0)) out.push('stile'); if (n && n.state === 'broken') out.push('proof'); out.push('strongbox'); return out; }
function keyOptions(S) { const W = S.story2.W; return [...(W.m.M5 === 'open' || W.word.reb >= 1 ? ['militia'] : []), 'bank', 'locked']; }
// Called by the sim when the captain goes to cross (act.ascend): true if the launch is packed (or the story has no say here);
// otherwise the launch card is opened and the crossing waits. When the keys are answered fx `launchReady` says to call act.ascend again.
export function launch(S) {
  const st = S.story2; if (!st || !A || !st.R.active || !gateOpen(S)) return true; const R = st.R;
  if (R.launch && R.launch.ready) return true;
  if (R.open || S.hail || S.decision) return false;
  const earned = launchOptions(S); openCard(S, '1.13', { lines: [['imber', TEXT['1.13'].imber]], fill: { home: S.home ? S.home.name : '' }, earned, keep: { earned }, via: 'decision', gov: null });
  return false;
}

// ---------------------------------------------------------------- what each answer does
const RESOLVE = {
  '1.1'(S, opt, by) {
    const W = S.story2.W; W.fileOpen = true; file(S, '1.1', 'log copied', by, 'First stop. The hold was not scanned.', 'Certification: the watch log may be copied');
    say(S, 'teller', TEXT['1.1'].teller); beatFx(S, '1.1', 'teller', TEXT['1.1'].teller);
    const e = S.ents.find(x => x.taleRole === 'prynne'); if (e) { e.ai.leave = true; e.taleRole = null; }
    done(S, '1.1'); W.people.prynne = { alive: true, state: null, bond: 0 };
  },
  '1.2'(S, opt, by, o) {
    const st = S.story2, W = st.W, R = st.R, sale = (o.ctx && o.ctx.sale) || saleFor(S);
    if (opt !== 'pass') {
      for (const k of sale.keys) delete S.ship.cargo[k];
      const got = opt === 'port' ? sale.port : opt === 'market' ? sale.port * 3 : 0;
      if (got > 0) { A.earn(S, got, 'trade', Math.min(sale.basis, got)); if (sale.tons) S.stats.tonsMoved += sale.tons; }
      A.repAdd(S, 'reb', opt === 'market' ? -1 : opt === 'give' ? 2 : 1);
      A.logMsg(S, opt === 'give' ? `Gave the Meridian Dawn ${sale.what}. Nothing asked.` : `Sold the Meridian Dawn ${sale.what} at ${opt === 'market' ? 'three times ' : ''}port price: ${A.fmt(got)}.`, 'trade');
      if (opt === 'give') W.people.penhale = { alive: true, state: 'friend', bond: 1 };
    } else A.logMsg(S, 'Flew on past the Meridian Dawn.', 'hail');
    if (by) R.orders.arrivals = opt;
    file(S, '1.2', opt, by, 'Gate arrivals: the Meridian Dawn', o.order);
    A.logMsg(S, `Standing Orders gain a line: Gate arrivals (${ARRIVALS[order(S, 'arrivals')]}).`, 'info');
    done(S, '1.2'); R.arrivals.next = TUNE.arrivalsEvery[0] + rnd(S) * (TUNE.arrivalsEvery[1] - TUNE.arrivalsEvery[0]); R.arrivals.applied = true;
    S.events = S.events.filter(e => !(e.cause === 'tale' && e.kind === 'famine'));
    R.queue.push({ what: 'thatcher', left: 2, n: 0 });
  },
  '1.2b'(S, opt, by) {
    const W = S.story2.W, e = S.ents.find(x => x.taleRole === 'thatcher' && !x.dead); if (!e) return;
    A.HAILS.fuel.resolve(S, { ent: e, from: 'the Borrowed Mule', kind: 'fuel' }, opt);
    if (!e.stranded) { e.name = 'Borrowed Mule'; A.befriend(S, e); if (e.friend) e.friend.spk = who('thatcher').id; W.people.thatcher = { alive: true, state: 'friend', bond: 1 }; }
    file(S, '1.2b', e.stranded ? 'left adrift' : 'fuelled', by, 'Gus Thatcher, Borrowed Mule');
  },
  '1.4'(S, opt, by, o) {
    const st = S.story2, W = st.W, R = st.R, c = o.ctx || { pay: rollsPay(S) }, cap = A.planetById(S, R.capital), from = S.dockedAt;
    W.m.M1 = opt; file(S, '1.4', opt, by, `Parish rolls for ${A.planetById(S, R.world).name}`, o.order);
    if (opt === 'carry') {
      const j = from ? jumpsTo(S, from.sys, cap.sys) : 3;
      if (from && from.id === cap.id) { A.earn(S, c.pay, 'mission'); R.rolls = 'carried'; rollsDelivered(S); }
      else { takeJob(S, { id: 'tale-rolls', tale: 'rolls', type: 'cargo', title: `Parish rolls for the Lane Office at ${cap.name}`, blurb: 'A strongbox for Corvin Sorn. Lawful cargo.', from: from ? from.id : R.home, gov: 'fed', dest: cap.id, destSys: cap.sys, jumps: j, tons: 0, pay: c.pay, rush: true, soft: true, due: Math.round(A.tripTime(S, Math.max(1, j)) * 2 + 120) }); R.rolls = 'carried'; }
      if (!by) say(S, 'teller', `A man named Sorn offered lawful cargo for the Lane Office at ${cap.name}, ${A.fmt(c.pay)}. Lawful cargo is within my orders. I took it.`);
    } else { R.rolls = 'left'; A.logMsg(S, 'Left Sorn\'s strongbox on the corner table. Factor Crane was at the bar, watching it.', 'story'); }
    done(S, '1.4');
  },
  '1.5'(S, opt, by, o) {
    const st = S.story2, W = st.W, R = st.R;
    if (opt === 'advance' && ((o.ctx && o.ctx.adv) || advanceOffer(S)).none) opt = 'none'; // (nothing she may fly to advance toward)
    W.m.M2 = opt; R.loyalty = opt === 'none' ? null : opt; file(S, '1.5', opt, by, 'First loyalty', o.order);
    if (opt === 'papers') { word(S, 'reb', 1); word(S, 'fed', -1); A.logMsg(S, 'Colonial papers are in the registry. Their price at their pads; the Federation will look harder.', 'story'); }
    else if (opt === 'endorse') { word(S, 'fed', 1); word(S, 'reb', -1); A.logMsg(S, 'The Lane Office has endorsed the licence. Schedule work is open to you.', 'story'); }
    else if (opt === 'advance' && !((o.ctx && o.ctx.adv) || advanceOffer(S)).none) { const a = (o.ctx && o.ctx.adv) || advanceOffer(S); W.advance = { owed: a.owed, amount: a.amount, hull: a.type, paid: 0, gross0: S.stats.gross || 0 }; if (a.amount > 0) S.credits += a.amount; A.logMsg(S, `The bank advances ${A.fmt(a.amount)} toward ${an(a.hull)}: fifteen in the hundred of what we earn until ${A.fmt(a.owed)} is repaid.`, 'story'); }
    else A.logMsg(S, by ? 'None of the three. The table breaks up.' : 'Teller: Three offers were made at the dock. Each would change a loyalty, and that is not mine to take. I let them go.', 'story');
    done(S, '1.5');
  },
  '1.6'(S) { const st = S.story2, W = st.W, R = st.R; R.stage.stile = 'done'; if (W.m.M1 === 'carry' && R.rolls === 'delivered') { const t = fill(S, TEXT['1.6'].teller); say(S, 'teller', t); beatFx(S, '1.6', 'teller', t); } },
  '1.6b'() { /* go round */ },
  '1.7'(S, opt, by, o) {
    const st = S.story2, W = st.W, R = st.R, n = notice(S);
    W.m.M3 = opt; file(S, '1.7', opt, by, `The lift at ${n ? n.world : ''}`, o.order);
    R.lift = { kind: opt, port: S.dockedAt && n && S.dockedAt.id !== n.planet ? S.dockedAt.id : R.home, runs: 0, id: null, next: 'out', k: 0 };
    if (opt === 'kit') { word(S, 'reb', 1); word(S, 'kes', -1); A.repAdd(S, 'fed', -15); W.people.kit = { alive: true, state: 'friend', bond: 1 }; A.logMsg(S, 'In front of Kit Sorrel\'s boats. No pay; the Colonies will remember it, and so will the squadron.', 'story'); }
    else if (opt === 'fares') A.logMsg(S, 'Carrying for House Crane at a third of nine hundred a head.', 'story');
    else if (opt === 'stores') { word(S, 'kes', 1); A.logMsg(S, 'Schedule job fourteen: bonded stores and the customs archive. Not passengers.', 'story'); }
    else A.logMsg(S, by ? `Stayed out of the lift at ${n ? n.world : 'the served world'}.` : 'Teller: Work that takes a side was offered. My orders say to wait for you on that. I waited, and it went to others.', 'story');
    done(S, '1.7');
  },
  '1.8'(S, opt, by) {
    const st = S.story2, R = st.R, L = R.lift || {}; file(S, '1.8', 'log copied', by, L.kind === 'kit' ? 'Inspected in front of the squadron: four minutes' : 'Every berth ticket: four minutes', 'Certification: the watch log may be copied');
    if (L.kind === 'kit') { R.truce = TUNE.truce; R.stage.truceT = S.arriveT; A.logMsg(S, 'Prynne\'s cutter sits across the squadron\'s line of fire. Four minutes.', 'story'); }
    else { const m = S.missions.find(x => x.id === L.id); if (m) m.deadline = S.t - 1; A.logMsg(S, 'Four minutes on the berth tickets. The rush bonus is gone.', 'story'); }
    done(S, '1.8'); R.cool = 0;
  },
  '1.9'(S, opt, by, o) {
    const R = S.story2.R, n = notice(S); if (!n || !R.day || R.day.pad || R.day.phase !== 'card') return;
    if (opt === 'in') wentIn(S, n, by, o); else standClear(S, n, by, o);
  },
  '1.9a'() { /* heard */ },
  '1.10'(S, opt, by, o) {
    const st = S.story2, W = st.W, R = st.R, h = S.home;
    W.m.M5 = opt; file(S, '1.10', opt, by, 'The vote; Harrow asks for the hangar', o.order); if (!R.revolt) revolt(S);
    if (opt === 'open' && h) {
      h.lentTo = 'militia'; const hp = A.planetById(S, h.planet); if (hp && hp.gov === 'fed') h.licence = 'revoked';
      word(S, 'reb', 1); W.people.harrow = { alive: true, state: 'friend', bond: 1 }; R.padAt = R.clock + TUNE.padAfter;
      let n = 0; if (A.shipJob) for (const r of (S.hangar || []).slice()) if (r.job.kind === 'idle' && A.shipJob(S, r.id, 'patrol', 'militia')) n++;
      A.logMsg(S, `The hangar at ${h.name} is open to the militia.${n ? ` ${n} of our stored hulls fly patrols under Captain Harrow.` : ''}${h.licence === 'revoked' ? ' The Federation has revoked the berth licence.' : ''}`, 'story');
    } else A.logMsg(S, by ? 'The hangar stays shut. Harrow nods and goes to find another roof.' : 'Teller: Captain Harrow asked for our hangar. The home is yours to risk, not mine. I said no.', 'story');
    const line = R.loyalty === 'papers' ? 'Blockade runs' : R.loyalty === 'endorse' ? 'Schedule work' : null; if (line) A.logMsg(S, `Standing Orders gain a line: ${line}.`, 'info');
    done(S, '1.10'); R.t110 = R.clock; route(S);
  },
  '1.11'(S, opt, by, o) {
    const st = S.story2, W = st.W, R = st.R;
    W.m.M6 = opt; file(S, '1.11', opt, by, 'Sorn offers the stripe', o.order);
    if (opt === 'take') {
      W.stripe = true; word(S, 'reb', -2); word(S, 'rha', -1); if (S.rep.pir > -70) A.repAdd(S, 'pir', -70 - S.rep.pir);
      W.people.pip = { alive: true, state: 'gone', bond: 0 }; say(S, 'pip', TEXT['1.11'].pip, 'crew'); beatFx(S, '1.11', 'pip', TEXT['1.11'].pip);
      const p = padNotice(S); R.padAt = null; if (p && (p.state === 'served' || p.state === 'due')) { p.state = 'withdrawn'; fx(S, { type: 'noticeWithdrawn', world: p.world, planet: p.planet, pad: true }); A.logMsg(S, `The Notice on our pad at ${p.world} has been withdrawn.`, 'story'); if (R.day && R.day.pad && R.day.phase !== 'over') { R.day.phase = 'over'; ownerGoes(S); } }
      fx(S, { type: 'stripe', on: true }); A.logMsg(S, 'A white stripe down the hull. Held and cleared ground is open to us now, and no white hull will come for us. Pip has gone ashore.', 'story');
    } else A.logMsg(S, by ? 'No stripe. Sorn crosses nothing off, and does not ask again.' : 'Teller: A man named Sorn offered a white stripe. That changes a loyalty. I declined for you.', 'story');
    done(S, '1.11'); R.t111 = R.clock; route(S);
  },
  '1.12'(S, opt, by, o) {
    const st = S.story2, P = st.R.picket; if (!P) return; file(S, '1.12', opt, by, `${who(P.who).name} on the Far Gate`, o.order);
    if (opt === 'fight') { P.state = 'fight'; const e = S.ents.find(x => x.picket && !x.dead); if (e) picketFight(S, e); A.logMsg(S, 'Going up anyway.', 'story'); }
    else A.logMsg(S, by ? 'Turned round at the Far Gate.' : 'Teller: The picket on the Far Gate told us to turn round. Firing on it is not mine to start. I turned round.', 'story');
    delete st.R.slips['1.12']; // (asked again, it is a new card with a new slip)
  },
  '1.12n'(S, opt, by, o) {
    const st = S.story2, P = st.R.picket; if (!P) return; const amount = (o.ctx && o.ctx.amount) || P.toll || tollFor(S); file(S, '1.12n', opt, by, 'Grandmother Nox on the Far Gate', o.order);
    if (opt === 'pay' && S.credits >= amount) { A.earn(S, -amount, 'tribute'); S.record.tributePaid += amount; A.logMsg(S, `${by ? 'Paid' : 'Teller: Tribute is within my orders. I paid'} Grandmother Nox ${A.fmt(amount)} at the turnstile.`, 'hail'); picketDone(S, 'paid'); }
    else if (opt === 'fight') { P.state = 'fight'; const e = S.ents.find(x => x.picket && !x.dead); if (e) picketFight(S, e); A.logMsg(S, 'Answered Grandmother Nox with the guns.', 'story'); }
    else A.logMsg(S, 'Turned round at the Far Gate.', 'hail');
    delete st.R.slips['1.12n'];
  },
  R5(S, opt, by, o) {
    const st = S.story2, R = st.R, n = padNotice(S); if (!n) return;
    if (opt === 'stand') { R.day.phase = 'in'; R.day.deaths0 = S.stats.deaths || 0; R.day.left = Math.max(R.day.left, TUNE.dayWindow * 0.75); file(S, 'R5', 'stand', by, `Stood over the pad at ${n.world}`, o.order); A.logMsg(S, `Making for ${n.world}, to stand over our own pad.`, 'story'); }
    else dayClear(S, n, by, o);
  },
  '1.13'(S, opt, by) {
    const st = S.story2, R = st.R;
    if (opt === 'stay') { R.launch = null; return; }
    R.launch = { carry: opt, keys: null, ready: false };
    const keys = keyOptions(S); openCard(S, '1.13k', { lines: [['teller', TEXT['1.13'].keys]], fill: { home: S.home ? S.home.name : '' }, keys, keep: { keys }, via: 'decision', gov: null });
  },
  '2.1'(S, opt, by) {
    const st = S.story2, W = st.W, R = st.R; W.fileOpen = true; file(S, '2.1', 'log copied', by, 'Arrived by launch. The Office pad.', 'Certification: the watch log may be copied');
    say(S, 'teller', 'He copied my watch log on the pad. Same inspector, new Reach. I am reporting it, as before.'); W.beats['2.1'] = 'done'; if (R.arr) R.arr.stage = 'home';
  },
  R5h(S, opt, by, o) { heldAnswer(S, opt, by, o); },
  '2.2'(S, opt, by) {
    const st = S.story2, W = st.W, R = st.R, ids = kesClerked(S), fine = regFine(S);
    const why = [W.m.M3 === 'kit' ? 'flying in front of Kit Sorrel\'s boats' : '', W.m.M4 === 'in' ? 'going in beside Reeve Pike on the day' : ''].filter(Boolean);
    R.ch2.reg = { planets: ids, fine, t: Math.round(S.t), why }; regKeep(S, R); W.beats['2.2'] = 'done';
    const sys = [...new Set(ids.map(id => (A.planetById(S, id) || {}).sys).filter(x => x != null))];
    fx(S, { type: 'regulation', planets: ids.slice(), systems: sys, on: true, fine });
    const t = fill(S, TEXT['2.2'].teller, { n: ids.length, why: why.length ? why.join(', and ') : 'non-compliance', fine: A.fmt(fine) }); say(S, 'teller', t); beatFx(S, '2.2', 'teller', t);
    file(S, '2.2', 'closed', by, `Closed by regulation: ${ids.length} ports${why.length ? `; the list names ${why.join(' and ')}` : ''}`, 'A regulation is not ours to answer');
  },
  '2.1h'(S, opt, by, o) {
    const st = S.story2, W = st.W, R = st.R, a = R.arr, offer = (o.ctx && o.ctx.offer) || (a && a.offer); if (a) { a.stage = 'done'; a.home = opt === 'take' && offer ? offer.home : 'office'; }
    W.m.H2 = opt === 'take' && offer ? offer.home : 'office'; file(S, '2.1h', W.m.H2, by, offer ? `A first home: ${offer.name}` : 'A first home', o.order);
    if (opt !== 'take' || !offer) { A.logMsg(S, by ? 'We stay on the Office pad for now.' : 'Teller: A first home was offered. Where the home stands is yours to choose. We are on the Office pad until you do.', 'story'); return; }
    S.home = { ...(S.home || {}), planet: offer.planet, sys: offer.sys, name: offer.name, since: S.day, kind: offer.home }; S._hd = null; if (offer.home === 'licensed') S.home.licence = 'licensed';
    if (offer.fee > 0) { const owed = Math.round(offer.fee * TUNE.advanceK); W.advance = W.advance && W.advance.owed > 0 ? { ...W.advance, owed: W.advance.owed + owed } : { owed, amount: offer.fee, hull: null, paid: 0, gross0: S.stats.gross || 0, mortgage: true }; }
    fx(S, { type: 'homeMoved', planet: offer.planet, sys: offer.sys, name: offer.name, fee: 0, by: offer.kind });
    A.logMsg(S, `${offer.name} is the home port now: ${offer.home === 'farm' ? 'a farm pad on Colonial ground' : offer.home === 'licensed' ? 'a licensed Federation berth' : offer.home === 'kept' ? 'a berth kept for the stripe' : 'a mortgaged berth in a free port'}.`, 'story');
  },
  '1.13k'(S, opt, by) {
    const st = S.story2, W = st.W, R = st.R; if (!R.launch) return;
    R.launch.keys = opt; R.launch.ready = true; W.m.M7 = `${R.launch.carry}/${opt}`; W.beats['1.13'] = 'done';
    file(S, '1.13', W.m.M7, by, `In the launch: ${LAUNCH[R.launch.carry].label}. The keys: ${KEYS[opt].label}`);
    say(S, 'teller', TEXT['1.13'].teller); beatFx(S, '1.13', 'teller', TEXT['1.13'].teller);
    fx(S, { type: 'launchReady', carry: R.launch.carry, keys: opt });
  },
};
function rollsDelivered(S) {
  const R = S.story2.R; R.rolls = 'delivered'; const t = fill(S, TEXT['1.4'].orme); say(S, 'orme', t); beatFx(S, '1.4', 'orme', t);
  for (const f of S.story2.W.file) if (f.id === '1.4') f.note += '; delivered';
}

// The purse race lost: the sim has just logged the loss ("…first, and we paid 5,272"), and the stake came back. One line says both,
// in place of the sim's: never "we paid" and then "it costs nothing" (ISS-08).
function purseLine(S, f) {
  const who = f.with || NAMES.reyk, at = (S.lastContest && S.lastContest.destName) || '', t = `${who} was down${at ? ` at ${at}` : ''} first. Reyk waves it off: the purse was somebody else's money, and losing it costs nothing this once.`;
  for (let i = 0; i < Math.min(6, S.log.length); i++) { const l = S.log[i]; if (l.t < S.t - 3) break; if ((l.text.includes(who) || /^Lost the race/.test(l.text)) && /(we paid|with it\.|before us\.|first)/.test(l.text) && !/waves it off/.test(l.text)) { l.text = t; l.kind = 'hail'; return; } }
  A.logMsg(S, t, 'hail');
}
// A job the story set with no fee (Kit's boats) is not "Paid 0. In good time: a quarter more." in the log: the line is said as it was.
function unpaidNote(S) {
  for (let i = 0; i < Math.min(6, S.log.length); i++) { const l = S.log[i]; if (l.kind !== 'mission' || !/ Paid 0\./.test(l.text)) continue; if (!/^(In front of Kit's boats|Kit's boats, out of)/.test(l.text)) continue; l.text = l.text.replace(/ Paid 0\.( In good time: a quarter more\.| Late: the fee is cut\.)?/, ' No fee was asked, and none was paid.'); }
}
// ---------------------------------------------------------------- the sim's events, read off S.fx (no hook needed: new entries are found from the tail)
function scanFx(S) {
  const a = S.fx; let i = a.length - 1; if (i < 0 || a[i]._t) return;
  while (i >= 0 && !a[i]._t) i--;
  for (i++; i < a.length; i++) { const f = a[i]; f._t = 1; onFx(S, f); }
}
// Called by the sim at the end of every step(): what the last tick announced is read before the renderer empties S.fx.
export function flush(S) { const st = S.story2; if (st && A && st.R.active) scanFx(S); else if (st && A && st.R.ch2) scanCh2(S); }
export function onFx(S, f) {
  const st = S.story2; if (!st || !A || !st.R.active) return; const W = st.W, R = st.R, n = notice(S), dn = dayNotice(S), P = R.picket;
  switch (f.type) {
    case 'job': {
      if (f.mission === 'tale-rolls') { if (f.what === 'completed') rollsDelivered(S); else if (f.what === 'failed') R.rolls = 'lost'; }
      if (f.what === 'completed') unpaidNote(S);
      const L = R.lift; if (L && L.id && f.mission === L.id) { if (f.what === 'completed') { if (L.leg === 'out' && n) liftArrived(S, n); else { if (!L.counted && n) liftCount(S, n); L.counted = false; L.id = null; L.next = 'out'; L.runs++; } } else if (f.what === 'failed') { L.id = null; L.next = 'out'; } }
      if (f.mission === 'tale-day' && f.what === 'completed' && dn && R.day && R.day.phase === 'in') dayWon(S, dn);
      break;
    }
    case 'explode': if (f.target && f.target.owner && dn && R.day && dn.state === 'due' && (R.day.phase === 'in' || (!R.day.pad && LIVE[R.day.phase] && S.manual && (f.target.pdmg || 0) > 0))) { if (R.day.phase !== 'in') goIn(S, dn); if (R.day.phase === 'in') dayWon(S, dn); } else if (f.target && f.target.picket && P && P.state !== 'gone') picketDone(S, 'fought'); break;
    case 'beaten': if (R.day && R.day.phase === 'in' && dn && S.sysId === dn.sys) dayLost(S, dn, 'beaten'); else if (P && P.state === 'fight' && S.sysId === R.edge) picketBeat(S); break;
    case 'contestEnd': if (R.purse) { const p = R.purse; R.purse = null; if (!f.won) { const lost = p.by0 - ((S.stats.by && S.stats.by.duel) || 0); if (lost > 0) A.earn(S, lost, 'duel'); f.refunded = true; f.refund = Math.max(0, lost); purseLine(S, f); } else { f.refunded = false; W.rival.bond += 1; } } break; // (f.refunded: the interface shows no loss for a purse waved off)
    case 'docked': {
      arrivalsDock(S, f.planet); { const p0 = A.planetById(S, f.planet); if (p0 && p0.inhabited) rumour(S, p0); }
      // a Federation pad copies the log: the slip number is printed on the next card
      const pl = A.planetById(S, f.planet);
      if (S.home && S.home.licence === 'revoked' && pl && pl.id === S.home.planet) { const fee = Math.min(Math.max(0, Math.floor(S.credits)), Math.round(A.stageRate(S) * 20)); if (fee > 0) { A.earn(S, -fee, 'fees'); A.logMsg(S, `The berth licence at ${pl.name} is revoked: ${A.fmt(fee)} to set down on our own pad.`, 'rep'); } }
      if (W.fileOpen && pl && pl.gov === 'fed' && R.slipCd <= 0) { R.slipCd = TUNE.slipEvery * (R.loyalty === 'papers' ? 0.5 : 1); const k = slip(S, pl.name); if (k % 3 === 0) say(S, 'teller', `Customs at ${pl.name} copied my watch log. Slip ${slipLabel(k)}.`, 'crew'); }
      break;
    }
    default:
  }
}

// ---------------------------------------------------------------- the clock
export function tick(S, dt) {
  const st = S.story2; if (!st || !A) return; const W = st.W, R = st.R;
  if (!R.active) { if (R.arr || W.advance || R.ch2) { if (R.open && R.wait[R.open.beat] != null) R.wait[R.open.beat] -= dt / clamp(S.speed || 1, 1, 4); R.clock += dt; if (R.ch2) scanCh2(S); R.acc += dt; if (R.acc >= 1) { R.acc = 0; cardWatch(S); advanceTick(S, W, R); arrivalTick(S, W, R); ch2Tick(S, W, R); } } return; }
  scanFx(S);
  // time away: no card expires, and a Notice stops at a tenth of its clock until the captain has been back a minute (rule 3)
  if (R.lastT != null && S.t - R.lastT > 5) { const gap = S.t - R.lastT; for (const n of R.notices) if (n.state === 'served') { const floor = n.total * 0.1; if (n.left > floor) n.left = Math.max(floor, n.left - gap); R.hold = 60; } }
  R.lastT = S.t;
  R.clock += dt; if (R.cool > 0) R.cool -= dt; if (R.slipCd > 0) R.slipCd -= dt; if (R.truce > 0) R.truce -= dt;
  const real = dt / clamp(S.speed || 1, 1, 4);
  if (R.open && R.wait[R.open.beat] != null) R.wait[R.open.beat] -= real;
  if (R.hold > 0) R.hold -= dt; else for (const n of R.notices) if (n.state === 'served') n.left -= dt;
  { const D = R.day; if (D && D.pad) { if (D.phase === 'in' || D.phase === 'card') D.left -= dt; } else if (D && LIVE[D.phase]) { const held = D.phase === 'card' && ((S.hailHeld && S.hailHeld.hail && S.hailHeld.hail.tale && S.hailHeld.hail.tale.beat === '1.9') || (S.mode !== 'space' && S.mode !== 'docked')); if (D.fight !== 'answering' && !held) D.left -= dt; /* (Pike's card held over a lost ship: the white hull waits with it) */ dayMove(S); if (D.fight === 'answering' || D.fight === 'breaking') holdShield(ownerEnt(S)); } } // (the white hull crosses at its even speed, and stops while it fights)
  const Ar = R.arrivals; if (Ar.left > 0) Ar.left -= dt; else if (Ar.next != null && Ar.next > 0) Ar.next -= dt;
  for (const q of R.queue) q.left -= dt;
  b13tick(S, W, R);
  R.acc += dt; if (R.acc < 1) return; R.acc = 0;
  second(S, W, R);
}
function second(S, W, R) {
  cardWatch(S);
  if (R.dark != null) dark(S, A.planetById(S, R.dark));
  advanceTick(S, W, R);
  // things said a little after
  for (const q of R.queue.slice()) {
    if (q.left > 0) continue;
    if (q.what === 'thatcher') { const e = S.ents.find(x => x.taleRole === 'thatcher' && !x.dead); if (!e || q.n > 20 || S.mode !== 'space') { R.queue.splice(R.queue.indexOf(q), 1); continue; } q.n++; if (openCard(S, '1.2b', { lines: [['thatcher', TEXT['1.2'].thatcher]], ent: e, from: 'Borrowed Mule', via: 'hail' })) R.queue.splice(R.queue.indexOf(q), 1); continue; }
    if (q.what === 'after') { q.n++; afterLog(S, q); if (R.open || S.hail || S.decision) continue; const docked = S.mode === 'docked' && !!S.dockedAt && !!S.dockedAt.inhabited; if (!docked && !(S.mode === 'space' && q.n > TUNE.afterSpace)) continue; if (aftermath(S, q, docked)) R.queue.splice(R.queue.indexOf(q), 1); continue; }
    R.queue.splice(R.queue.indexOf(q), 1);
    if (q.what === 'imber') { say(S, 'imber', TEXT['1.9'].imber, 'crew'); beatFx(S, '1.9', 'imber', TEXT['1.9'].imber); }
    if (q.what === 'tolm' && S.sysId === q.sys && S.mode === 'space') { for (let i = 0; i < 2; i++) { const e = A.spawnNpc(S, 'hauler', { gov: 'none', role: 'trader', team: 'trader', byJump: true, name: 'Tolm salvage boat' }); e.taleRole = 'tolm'; } A.logMsg(S, 'Tolm salvage boats have jumped in for the wreck.', 'event'); }
  }
  if (R.day && R.day.phase !== 'over' && R.day.phase !== 'eve') { b19(S, W, R); liftTick(S, W, R); return; } // on the day nothing else opens (on its eve the chapter goes on)
  if (W.beats['1.9']) { b12(S, W, R); revoltTick(S, W, R); padTick(S, W, R); b110(S, W, R); b111(S, W, R); b112(S, W, R); liftTick(S, W, R); return; }
  b11(S, W, R); b12(S, W, R); b14(S, W, R); b15(S, W, R); b16(S, W, R); b17(S, W, R); if (R.day && R.day.phase === 'eve') b19(S, W, R); liftTick(S, W, R);
}

// ---------------------------------------------------------------- for the interface
export function setOrder(S, key, value) { const st = S.story2; if (!st || !(key in st.R.orders)) return false; st.R.orders[key] = value; return true; }
// The story's Standing Orders lines, for the panel: one row a line,
//   { path, group, label, value, met (has the captain met the question yet), via ('setStanding' | 'taleOrder': which act call sets it),
//     options: [{ value, label, desc }], desc (what the AI does under the current value) }.
export function orderRows(S) {
  const st = S.story2; if (!st) return []; const W = st.W, R = st.R, out = [];
  const row = (path, label, value, met, via, opts) => out.push({ path, group: 'The story', label, value, met: !!met, via, options: opts.map(([v, l, d]) => ({ value: v, label: l, desc: d })), desc: (opts.find(x => x[0] === value) || [0, 0, ''])[2] });
  row('arrivals', 'Ships down the Far Gate want food and fuel', order(S, 'arrivals') || 'port', W.beats['1.2'] === 'done', 'setStanding', [['port', 'Port price', 'It sells them food, water and medicine at the port price and a little over.'], ['market', 'What they will bear', 'It charges them half as much again. The Colonies think less of you each time.'], ['give', 'Give it', 'It hands back half of what the sale made. The Colonies remember it.'], ['pass', 'Pass', 'It trades there as at any port and takes no side.']]);
  row('sided', 'Work that takes a side', !!order(S, 'sided'), !!W.beats['1.7'] || !!(R.open && R.open.beat === '1.7'), 'setStanding', [[true, 'Yes', 'It may take paid work for one side of a Notice (fares, Schedule jobs) if its risk setting is careful or steady. It never flies in front of a rescue: that is yours.'], [false, 'Wait for me', 'It leaves such work for you. If you are away, the work goes to others.']]);
  row('defend', 'Defend friends', !!order(S, 'defend'), !!W.beats['1.9'] || !!R.day, 'setStanding', [[true, 'Yes', 'With risk set to bold, it goes in beside a friend who asks on the day a Notice runs out.'], [false, 'No', 'It stands clear on the day a Notice runs out.']]);
  if (R.loyalty === 'papers') row('blockade', 'Blockade runs', !!order(S, 'blockade'), !!W.beats['1.10'], 'taleOrder', [[true, 'Yes', 'It may run cargo past a Federation squadron for the Colonies. (No such work is offered until the next Reach.)'], [false, 'Wait for me', 'It leaves blockade runs for you.']]);
  if (R.loyalty === 'endorse') row('schedule', 'Schedule work', !!order(S, 'schedule'), !!W.beats['1.10'], 'taleOrder', [[true, 'Yes', 'It may take the Lane Office\'s Schedule jobs. (No such work is offered until the next Reach.)'], [false, 'Wait for me', 'It leaves Schedule work for you.']]);
  return out;
}
// Send the ship to the Far Gate system (where the picket sits, and the arrivals come down).
export function goGate(S) { const st = S.story2; if (!st || !A || !st.R.active || st.R.edge == null) return false; return A.act.plotCourse(S, st.R.edge); }
// The day for the interface, the chart and the score: phase 'eve' | 'card' | 'in' | 'clear' | 'over'; left: seconds until the white
// hull reaches the pad (it stops while it fights); countdown: the Notice's last day; fight: 'crossing' | 'answering' | 'breaking';
// militia { boats, of }; hull { p (0..1 of its crossing), eta, moving, from (the Gate's system), to, chart {x, y} on the galaxy chart,
// local {x, y} in the world's system, hp }; outcome 'won' | 'lost' | 'clear' and stars once it is over.
function dayState(S) {
  const R = S.story2.R, D = R.day, out = { phase: D.phase, left: Math.max(0, D.left), pad: !!D.pad, total: D.total || TUNE.dayWindow, fight: D.fight || null, outcome: D.outcome || null, stars: D.stars ?? null };
  const n = D.pad ? null : notice(S); if (!n) return out;
  out.countdown = D.phase === 'eve' ? Math.max(0, n.left) : 0; out.militia = { boats: D.militia || 0, of: TUNE.militiaBoats }; out.pikeAlone = !!D.pikeGo;
  if (LIVE[D.phase]) {
    const g = S.gal, a = g.systems[R.edge] || g.systems[n.sys], b = g.systems[n.sys], fighting = D.fight === 'answering' || D.fight === 'breaking', p = fighting ? 1 : clamp(1 - D.left / D.total, 0, 1);
    out.hull = { p, eta: Math.max(0, D.left), moving: D.fight !== 'answering', from: a.id, to: b.id, chart: { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p }, local: hullAt(S, n), hp: D.hp ?? 1 };
  }
  return out;
}
export function state(S) {
  const st = S.story2; if (!st) return null; const W = st.W, R = st.R, ch = CHAPTERS[W.ch] || { n: W.ch, title: '', beats: [] }, n = notice(S), pn = padNotice(S), P = R.picket;
  const card = S.hail && S.hail.tale ? { beat: S.hail.tale.beat, via: 'hail', left: S.hail.left, total: S.hail.total, auto: S.hail.auto, tale: S.hail.tale } : S.decision && S.decision.kind === 'tale' ? { beat: S.decision.beat, via: 'decision', left: S.decision.left, total: S.decision.total, auto: S.decision.auto, tale: S.decision.tale } : null;
  const nv = x => ({ world: x.world, planet: x.planet, sys: x.sys, state: x.state, t0: x.t0, until: x.due, deadline: x.due, left: Math.max(0, x.left), total: x.total, days: x.days, n: x.n, lifted: x.lifted, held: !x.pad && (x.state === 'served' || x.state === 'due') ? 'fed' : null, home: !!x.home, pad: !!x.pad, paused: R.hold > 0, label: x.state === 'served' ? `NOTICE · ${x.days} day${x.days === 1 ? '' : 's'}` : x.state === 'cleared' ? 'CLEARED' : x.state === 'broken' ? 'NOTICE BROKEN' : x.state === 'withdrawn' ? '' : 'NOTICE · today', unit: x.pad ? 'ships' : 'people', ch: x.ch2 ? 2 : 1, stake: x.pad ? { ...(x.stake || { ships: 0, tons: 0 }) } : null, move: x.pad ? { free: (x.state === 'served' || x.state === 'due') && !!S.home && S.home.planet === x.planet, by: 'militia', can: !moveWhy(S), why: moveWhy(S) } : null });
  const alive = {}; for (const [k, p] of Object.entries(W.people)) alive[k] = p.alive !== false;
  return {
    active: R.active, ch: W.ch, chapter: { n: ch.n, title: ch.title, beats: ch.beats.slice() }, clock: R.clock, minute: Math.floor(R.clock / 60),
    beats: { ...W.beats }, beatsDone: ch.beats.filter(b => W.beats[b]), beatsLeft: ch.beats.filter(b => !W.beats[b]), complete: gateOpen(S), gateOpen: gateOpen(S),
    choices: { ...W.m }, route: W.route, word: { ...W.word }, people: JSON.parse(JSON.stringify(W.people)), alive, rival: { ...W.rival, name: NAMES.reyk },
    file: { number: TUNE.file, open: !!W.fileOpen, slip: W.slip, label: W.slip ? slipLabel(W.slip) : null, entries: W.file },
    card, notice: n ? nv(n) : null, homeNotice: pn ? nv(pn) : null, notices: R.notices.map(nv),
    worlds: R.active ? { home: R.home, capital: R.capital, noticeWorld: R.world, noticeSys: R.worldSys, edgeSys: R.edge, edgePort: R.edgePort } : null,
    gate: R.gate ? { ...R.gate, label: 'inbound only', arrivals: R.arrivals.left > 0 } : null,
    orders: { decide: decideMode(S), arrivals: order(S, 'arrivals'), lawful: lawful(S), sided: !!order(S, 'sided'), defend: !!order(S, 'defend'), blockade: !!order(S, 'blockade'), schedule: !!order(S, 'schedule') },
    loyalty: R.loyalty, advance: W.advance ? { ...W.advance } : null, lift: R.lift ? { kind: R.lift.kind, runs: R.lift.runs, leg: R.lift.leg || null, shipRuns: R.lift.shipRuns || 0, ships: (S.hangar || []).filter(r => r.job && r.job.lift).map(r => r.id) } : null,
    day: R.day ? dayState(S) : null, marks: W.marks.map(m => ({ ...m })), days: W.days.map(d => ({ ...d })),
    revolt: R.revolt ? { systems: R.revolt.sys.slice() } : null, home: S.home ? { planet: S.home.planet, name: S.home.name, lentTo: S.home.lentTo || null, licence: S.home.licence || 'good', freeMove: S.home.freeMove || null, kind: S.home.kind || null } : null,
    picket: P ? { who: P.who, state: P.state, sys: R.edge, losses: P.losses, speaker: who(P.who), toll: P.toll || null } : null,
    gateRule: gateRule(S), stars: starSources(S), arrival: R.arr ? { ...R.arr } : null,
    held: R.ch2 && R.ch2.held ? { systems: R.ch2.systems.slice() } : null, // chapter two: the ringed systems held by the Federation (their Notices are in notices, with ch: 2)
    regulation: R.ch2 && R.ch2.reg ? { planets: R.ch2.reg.planets.slice(), systems: [...new Set(R.ch2.reg.planets.map(id => (A.planetById(S, id) || {}).sys).filter(x => x != null))], fine: regFine(S), why: R.ch2.reg.why.slice(), label: 'Closed by regulation' } : null,
    launch: { needed: gateOpen(S), ready: !!(R.launch && R.launch.ready), carry: R.launch ? R.launch.carry || null : null, keys: R.launch ? R.launch.keys || null : null, options: R.active ? launchOptions(S) : [], keyOptions: R.active ? keyOptions(S) : [] },
    orderRows: orderRows(S), seal: W.seal, stripe: W.stripe, rear: W.rear.slice(), end: W.end,
  };
}
