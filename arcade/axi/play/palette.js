// One palette per world.
//
// A world's colours are not invented: they are measured off that world's own
// tile sheet, so the sky, the water tint, the HUD and the dialogue box belong to
// the same family as the art standing in front of them. Every value below with
// a "measured" note is the dominant colour of a named tile in the atlas,
// quantised to five bits per channel and read back with tools/pack_atlas.py's
// output. The rest are stated tints of those, and say which.
//
// Adding a world means adding its sheet, measuring it the same way, and putting
// the result here. Nothing else in the game hard-codes a colour.

const WORLD1 = {
  name: 'Lilypad Meadows',

  ink: '#402030',          // measured: the outline colour the whole sheet uses
  white: '#f8f8f8',        // measured: cloud and highlight white

  skyTop: '#6fb7ee',       // tint of the measured water blue, toward the sky
  skyLow: '#bfe4fb',       // a paler tint of the same
  cloud: '#d0e8f8',        // measured: cloud shadow

  water: '#2878e0',        // measured: water body
  waterDeep: '#1a4a98',    // measured: the darker band of the same tile
  waterTop: '#4f97ee',     // just under the surface, where the light gets in
  waterCrest: '#dff2ff',   // the foam along the waterline
  waterGlint: '#a8dcff',   // and the light rolling under it
  waterFilm: 'rgba(40,120,224,0.42)',   // the same blue, as a tint over terrain

  grass: '#48b840',        // measured: lily pad and grass green
  grassDark: '#309040',    // measured: the shaded green beside it
  vine: '#208038',         // measured: vine green
  dirt: '#b06038',         // measured: earth
  dirtLight: '#d89050',    // measured: the lit face of the same
  wood: '#b86838',         // measured: plank and log
  stone: '#989090',        // measured: marker, shrine and ruins

  bloom: '#f8b0d0',        // measured: cherry blossom and flower banks
  bloomDeep: '#f890c0',    // measured: the deeper petal tone
  lotus: '#f87088',        // measured: mushroom cap and lotus
  // The pennant at the end of a stage, multiplied over white cloth. Her
  // own pink, a shade deeper, so it reads as hers from across the screen.
  // The goal pole and its pennant, both drawn rather than blitted. Chosen to
  // sit in this world rather than measured off a tile, because there is no
  // tile any more: the pole art was a decorative stake that could not be
  // stretched, and the pennant came back white twice from a prompt that asked
  // for pink in capitals.
  pole: '#9a8a4e',
  poleLit: '#c8b87a',
  poleDark: '#5f5327',
  poleShine: '#fff4c8',
  flagPink: '#fb5f9e',
  flagLit: '#ffa6cd',
  flagDeep: '#d43876',
  flagFold: 'rgba(255,255,255,0.30)',
  ink: '#2a1330',
  // The card between stages. Night rather than black: a flat fill is a
  // dialog box and a gradient is a place.
  cardNear: '#2b2560',
  cardFar: '#0c0820',
  cardGlow: 'rgba(255,214,120,0.55)',

  // Collectibles are chosen against the world's sky rather than from the art,
  // because their job is to be seen. In a blue-skied world that means a white
  // core with a dark rim; a world with a dark sky will want the opposite.
  dew: '#9df0ff',
  dewCore: '#ffffff',
  dewRim: 'rgba(8,52,86,0.85)',
  dewShadow: 'rgba(12,40,70,0.30)',
  pearl: '#f8f0f8',

  // The portal in the shrine's face. Not measured off any tile: the shrine is
  // carved stone and what turns inside it is drawn, so these are chosen to sit
  // against that pale grey -- deep at the rim, bright at the throat.
  portalRim: '#123a86',
  portal: '#2f7ede',
  portalCore: '#dff4ff',
  portalArm: 'rgba(150,226,255,0.55)',

  // Interface. Dark enough to sit over a bright world, tinted toward its ink.
  uiPanel: 'rgba(22,16,40,0.58)',
  uiPanelSolid: 'rgba(16,12,32,0.92)',
  uiEdge: 'rgba(159,232,255,0.65)',
  uiText: '#ffffff',
  uiDim: 'rgba(255,255,255,0.6)',
  uiAccent: '#9fe8ff',
  uiOnLight: '#2b5f8a',    // glyphs drawn on the pale control buttons
  uiWarn: '#ff9a9a',
  uiGold: '#fff6c0',

  // Only drawn when the atlas fails to load.
  fallbackGrass: '#48b840',
  fallbackDirt: '#b06038',
  fallbackAxi: '#f9a8c4',
  fallbackBug: '#b06038',
};

export const WORLDS = { 1: WORLD1 };

/** The palette for a world, falling back to World 1 until that world exists. */
export function paletteFor(world) {
  return WORLDS[world] || WORLD1;
}
