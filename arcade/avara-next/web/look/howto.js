// The controls as a picture: the keys you need first, drawn where they sit on a keyboard,
// and the mouse's buttons. It shows on the way into a match for a browser's first few
// matches (until the mouse is captured), and H brings it up any time; H again is the full
// list (CONTROLS in main.js). The keys are the player's own bindings (menu.js).
import { keyName } from "./menu.js";

const STYLE = `
#howto { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -54%); z-index: 20; pointer-events: none;
  display: none; padding: 1.3em 1.8em 1.1em; color: #e9eef6; background: #08121cdd; border: 1px solid #6fc8ff55;
  font: 400 clamp(13px, 0.45vw + 8px, 17px)/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px); }
#howto.on { display: block; }
#howto h2 { margin: 0 0 0.9em; text-align: center; font: 600 1.05em/1.2 ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.2em; text-transform: uppercase; color: #8fd6ff; }
#howto .row { display: flex; gap: 2.6em; align-items: flex-start; justify-content: center; }
#howto .kb { display: grid; grid-template-columns: repeat(10, 1.7em); grid-auto-rows: 2.6em; gap: 0.55em 0.35em; }
#howto .k { display: flex; flex-direction: column; align-items: center; }
#howto .cap { box-sizing: border-box; width: 100%; height: 1.75em; display: flex; align-items: center; justify-content: center;
  font: 600 0.9em/1 ui-monospace, SFMono-Regular, Menlo, monospace; color: #fff; background: #17304a; border: 1px solid #8fd6ffaa;
  border-radius: 4px; box-shadow: 0 2px 0 #0b1a28; white-space: nowrap; overflow: hidden; }
#howto .what { margin-top: 0.15em; font-size: 0.78em; color: #b9c8d8; white-space: nowrap; }
#howto .mouse { display: flex; gap: 0.8em; align-items: center; }
#howto .mouse svg { width: 4.6em; height: auto; flex: none; }
#howto .mouse ul { list-style: none; margin: 0; padding: 0; font-size: 0.9em; }
#howto .mouse li { margin: 0.25em 0; white-space: nowrap; }
#howto .mouse b { color: #ffd166; font-weight: 600; }
#howto .also { margin: 1.1em 0 0; text-align: center; font-size: 0.85em; color: #b9c8d8; }
#howto .also kbd { font: 600 0.9em/1 ui-monospace, SFMono-Regular, Menlo, monospace; color: #fff; padding: 0.15em 0.4em; border: 1px solid #8fd6ff88; border-radius: 3px; }
#howto .go { margin: 0.9em 0 0; text-align: center; font: 600 1.1em/1.2 system-ui, sans-serif; color: #ffd166; }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** A drawn mouse: the button named by `lit` ("left", "right" or "middle") lit up in each. */
const MOUSE = `<svg viewBox="0 0 60 92" aria-hidden="true">
  <path d="M30 4 C14 4 6 16 6 32 V60 C6 78 16 88 30 88 C44 88 54 78 54 60 V32 C54 16 46 4 30 4 Z" fill="#17304a" stroke="#8fd6ffaa" stroke-width="2"/>
  <path d="M30 4 C14 4 6 16 6 32 V38 H29 V4 Z" fill="#ffd166" opacity="0.9"/>
  <path d="M31 4 V38 H54 V32 C54 16 46 4 31 4 Z" fill="#8fd6ff" opacity="0.55"/>
  <rect x="27" y="12" width="6" height="14" rx="3" fill="#08121c" stroke="#8fd6ff" stroke-width="1.5"/>
  <path d="M30 48 v24 M18 60 h24 M30 48 l-4 5 M30 48 l4 5 M30 72 l-4 -5 M30 72 l4 -5 M18 60 l5 -4 M18 60 l5 4 M42 60 l-5 -4 M42 60 l-5 4" stroke="#b9c8d8" stroke-width="2" fill="none" stroke-linecap="round"/>
</svg>`;

export function buildHowTo(settings) {
  const style = document.createElement("style");
  style.textContent = STYLE;
  document.head.append(style);
  const root = document.createElement("div");
  root.id = "howto";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Controls");
  document.body.append(root);
  let drawn = "";

  // The first keyboard key of an action (mouse buttons are drawn on the mouse).
  const keyOf = (id) => keyName(settings.codes(id).find((c) => !c.startsWith("Mouse")) ?? "") || "—";
  const mouseHas = (id, n) => settings.codes(id).includes(`Mouse${n}`);

  function html({ clickToPlay }) {
    const classic = settings.get("controls") === "classic";
    // [column, row, width in columns, key, what it does]
    const keys = [
      [1, 1, 2, keyOf("scoutView"), "scout view"],
      [3, 1, 2, keyOf("missile"), "missile"],
      [5, 1, 2, keyOf("forward"), "walk"],
      [7, 1, 2, keyOf("grenade"), "grenade"],
      [9, 1, 2, keyOf("boost"), "boost"],
      [4, 2, 2, keyOf("left"), classic ? "turn" : "step"],
      [6, 2, 2, keyOf("back"), "back"],
      [8, 2, 2, keyOf("right"), classic ? "turn" : "step"],
      [3, 3, 7, keyOf("jump"), "jump: hold, then let go"],
    ];
    const kb = keys.map(([c, r, w, k, what]) => `<div class="k" style="grid-column:${c} / span ${w};grid-row:${r}"><span class="cap">${esc(k)}</span><span class="what">${esc(what)}</span></div>`).join("");
    const fire = mouseHas("fire", 0) ? "Fire" : "—";
    const right = mouseHas("grenade", 2) ? "Arm a grenade" : mouseHas("aim", 2) ? "Look straight ahead" : "—";
    const mouse = `<div class="mouse">${MOUSE}<ul>
      <li><b>Left</b> ${esc(fire)}</li>
      <li><b>Right</b> ${esc(right)}</li>
      <li><b>Move</b> Look and aim</li>
    </ul></div>`;
    const also = [
      [keyOf("stance"), "hold + mouse: raise / lower"],
      [keyOf("scores"), "hold: scores"],
      [keyOf("help"), clickToPlay ? "this card" : "again: every key"],
      [keyOf("menu") !== "—" ? `Esc / ${keyOf("menu")}` : "Esc", "menu and settings"],
    ].map(([k, what]) => `<kbd>${esc(k)}</kbd> ${esc(what)}`).join(" &nbsp;·&nbsp; ");
    // The cameras, named as the label at the top of the view names them.
    const scheme = settings.get("controls");
    const own = scheme === "shooter" ? "over your shoulder (Shooter)" : scheme === "classic" ? "your eyes (Classic: A/D turn the legs)" : "your eyes (Modern: the keys walk where you look)";
    const views = [
      ["", `View: ${own}`],
      [keyOf("scoutView"), "scout camera: watch yourself from your scout"],
      [keyOf("scout"), "fly the scout"],
      [keyOf("aim"), "look straight ahead"],
    ].map(([k, what]) => (k ? `<kbd>${esc(k)}</kbd> ${esc(what)}` : esc(what))).join(" &nbsp;·&nbsp; ");
    return `<h2>Controls</h2><div class="row"><div class="kb">${kb}</div>${mouse}</div>
      <p class="also">${also}</p><p class="also">${views}</p>${clickToPlay ? `<p class="go">Click to play</p>` : ""}`;
  }

  return {
    /** Shown (`clickToPlay`: on the way in, before the mouse is captured) or not. */
    update(show, { clickToPlay = false } = {}) {
      root.classList.toggle("on", !!show);
      if (!show) return;
      const h = html({ clickToPlay });
      if (h !== drawn) { root.innerHTML = h; drawn = h; }
    },
  };
}
