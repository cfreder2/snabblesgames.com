// What the player has chosen, and where it is kept.
//
// Whether there is sound, how loud it is, how often the screen is redrawn, and
// three for a phone: where the stick sits, how the jump is pressed, and
// whether tilting it steers. They are kept in localStorage, so a choice survives a
// reload -- a setting you have to make again every time is not a setting, it
// is a prompt.
//
// Nothing here touches the game. The game reads this and applies it, which is
// what keeps the panel drawable on the title screen without the title screen
// knowing what a gain node is.

const KEY = 'axi.settings';

// 0 means whatever the display does, which is the right default: a game that
// caps itself on a 120Hz screen for no reason has thrown away the screen.
export const FPS_CHOICES = [0, 30, 60];

// Where the touch stick sits: wherever the thumb lands on the left half of the
// screen, or in one fixed place in the corner.
export const STICK_CHOICES = ['anywhere', 'fixed'];

// How the jump is pressed: anywhere on the right half of the screen, a big A
// button, or the A button at its old size.
export const JUMP_CHOICES = ['side', 'big', 'button'];

// Tilt assist is off unless asked for: a phone that steers the moment it is
// picked up is a phone that walks her into things.
const DEFAULTS = { muted: false, volume: 0.6, fps: 0, stick: 'anywhere', jump: 'side', tilt: false,
                   aX: null, aY: null };   // where the A button is, as a share of the screen; null is the corner

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Whatever was saved, with anything missing or nonsense replaced. */
export function load() {
  const out = { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return out;
    const got = JSON.parse(raw);
    if (typeof got.muted === 'boolean') out.muted = got.muted;
    if (Number.isFinite(got.volume)) out.volume = clamp(got.volume, 0, 1);
    if (FPS_CHOICES.includes(got.fps)) out.fps = got.fps;
    if (STICK_CHOICES.includes(got.stick)) out.stick = got.stick;
    if (JUMP_CHOICES.includes(got.jump)) out.jump = got.jump;
    if (typeof got.tilt === 'boolean') out.tilt = got.tilt;
    if (Number.isFinite(got.aX) && Number.isFinite(got.aY)) {
      out.aX = clamp(got.aX, 0, 1); out.aY = clamp(got.aY, 0, 1);
    }
  } catch { /* private mode, a full disk, a hand-edited value: use defaults */ }
  return out;
}

export function save(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      muted: !!s.muted, volume: clamp(s.volume, 0, 1), fps: s.fps,
      stick: s.stick, jump: s.jump, tilt: !!s.tilt,
      aX: Number.isFinite(s.aX) ? s.aX : null, aY: Number.isFinite(s.aY) ? s.aY : null,
    }));
  } catch { /* not being able to remember is not a reason to fail now */ }
}
