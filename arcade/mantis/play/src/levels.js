// The levels, in order. Finishing one leads to the next; the title lets you pick.
import { buildMeadow } from './level.js';
import { buildMarsh } from './marsh.js';
import { buildAlien } from './alien.js';
import { buildVolcano } from './volcano.js';
import { buildHarbour } from './harbour.js';
import { buildMinus } from './minus.js';

export const LEVELS = [
  // ambience: the level's own sound (audio.js); calm: its music's mood (music.js) when
  // nothing bigger is happening; its world's music(m) names the moods of its key moments.
  // par: seconds, the race's yardstick (score.js: the time bonus runs out at 2.5x par);
  // about the regression bot's whole-level run
  { id: 'meadow', name: 'THE MEADOW', build: buildMeadow, ambience: 'meadow', par: 70, calm: 'meadow' },
  { id: 'marsh', name: 'THE MARSH', build: buildMarsh, ambience: 'marsh', par: 70, calm: 'marsh' },
  { id: 'alien', name: 'THE SPORE MOON', build: buildAlien, ambience: 'spore', par: 75, calm: 'spore' },
  { id: 'volcano', name: 'THE VOLCANO', build: buildVolcano, ambience: 'volcano', par: 77, calm: 'volcano', tracks: ['rex-chase-mantis', 'eruption-mantis'] },
  { id: 'harbour', name: 'THE HARBOUR', build: buildHarbour, ambience: 'harbour', par: 90, calm: 'caribbean', tracks: ['pirates-mantis', 'sinking-mantis', 'flight-mantis'] },
  // a secret: never in the order or on the title's picker; the meadow's saucer takes you
  // there (level.js), and it goes on to the marsh
  { id: 'minus', name: 'WORLD −1', build: buildMinus, ambience: 'spore', par: 45, calm: 'spore', secret: true },
];
// the levels in order, before the secret ones
export const MAIN = LEVELS.filter(L => !L.secret).length;
