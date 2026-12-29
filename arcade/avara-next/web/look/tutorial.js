// First-run tips: a short sequence of large cards near the top of the view, one action at a
// time (move, look, fire, grenade, missile, scout, jump and stance), each naming the
// player's own keys. A card goes when its action is done (after a moment, so it can be
// read), or with Enter; Backspace skips the rest. Shown once per browser, in a browser's
// first bot matches (main.js decides), and Settings can show them again (menu.js "Tips").
// The steps and their order are plain data, tested in web/test/tutorial.test.mjs;
// buildTutorial draws them.
//
// A level's own prompts use the same card: a `text` object with a `title` (docs/LEVELS.md,
// "Prompts") shows its line on the card, under the title, when its signal comes, as a
// tutorial mission's stations do. "{fire}" and the like in the line name the player's own
// keys. levelPrompts and promptRun are plain data too; buildPrompts draws them.

export const TIPS_KEY = "avaraNext.tipsDone";

/**
 * The steps, worded with the player's bindings: `keys(id)` gives an action's keys as text
 * ("W", "Left click"), `scheme` the controls ("modern", "classic", "shooter"). Each step is
 * { id, title, text, done: [actions that complete it] } ("look" is done by moving the mouse).
 */
export function tutorialSteps(keys, scheme = "modern") {
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const move = [keys("forward"), keys("left"), keys("back"), keys("right")].join(" ");
  return [
    { id: "move", title: "Move", text: scheme === "classic"
      ? `${cap(keys("forward"))} and ${keys("back")} walk the legs, ${keys("left")} and ${keys("right")} turn them.`
      : `${cap(move)} walk: forward where you look, and step to the sides.`, done: ["forward", "back", "left", "right"] },
    { id: "look", title: "Look", text: "Move the mouse to turn your head and aim. Your legs follow.", done: ["look"] },
    { id: "fire", title: "Fire", text: `${cap(keys("fire"))} fires your plasma cannons. Holding it keeps firing while they recharge.`, done: ["fire"] },
    { id: "grenade", title: "Grenade", text: `${cap(keys("grenade"))} arms a grenade, then ${keys("fire")} throws it. Press ${keys("grenade")} again to put it away.`, done: ["grenade"] },
    { id: "missile", title: "Missile", text: `${cap(keys("missile"))} arms a smart missile. Put your sight on a target, then ${keys("fire")} to launch it.`, done: ["missile"] },
    { id: "scout", title: "Scout", text: `${cap(keys("scoutView"))} watches yourself from your scout drone; ${keys("scout")} flies it.`, done: ["scoutView", "scout"] },
    { id: "jump", title: "Jump and stance", text: `Hold ${keys("jump")} to crouch and gather, let go to leap. Hold ${keys("stance")} and move the mouse to stand taller or lower.`, done: ["jump", "stance"] },
  ];
}

/**
 * The sequence's state, without drawing: `act(id)` says the player did an action, `next()`
 * moves on, `skip()` ends it, `tick(dt)` passes time. A step done before it has been up
 * `READ_S` seconds waits that long, so every card can be read. `step` is the current step
 * or null when finished; `finished` once all are done or skipped.
 */
export const READ_S = 1.6;
export function tutorialRun(steps) {
  let i = 0, shown = 0, doneAt = null, finished = false;
  const run = {
    get step() { return finished ? null : steps[i]; },
    get index() { return i; },
    get finished() { return finished; },
    act(id) {
      if (finished || doneAt !== null) return;
      if (steps[i].done.includes(id)) doneAt = shown;
    },
    next() {
      if (finished) return;
      i++; shown = 0; doneAt = null;
      if (i >= steps.length) finished = true;
    },
    skip() { finished = true; },
    tick(dt) {
      if (finished) return;
      shown += dt;
      if (doneAt !== null && shown >= Math.max(READ_S, doneAt + 0.5)) run.next();
    },
  };
  return run;
}

/**
 * The actions a level's line may name in braces ("{fire}", "{jump}"), as menu.js ACTIONS
 * has them; "{move}" is the four walking keys. A name not here is left as written.
 */
export const KEY_NAMES = ["forward", "back", "left", "right", "strafeLeft", "strafeRight", "jump", "down", "stance", "fire", "grenade", "missile", "boost", "scoutView", "scout", "aim", "scores", "help"];

/**
 * A level's line with the player's keys in it: each "{action}" becomes `keys(action)`,
 * capitalised where it starts a sentence. Lines without braces come back as they are.
 */
export function fillKeys(text, keys) {
  return String(text).replace(/\{([A-Za-z]+)\}/g, (all, id, at, whole) => {
    let k;
    if (id === "move") k = ["forward", "left", "back", "right"].map((a) => keys(a)).join(" ");
    else if (KEY_NAMES.includes(id)) k = keys(id);
    else return all;
    const starts = at === 0 || /[.!?:]\s+$/.test(whole.slice(0, at));
    return starts ? k.charAt(0).toUpperCase() + k.slice(1) : k;
  });
}

/**
 * A level's prompts: its `text` objects that have a `title`, in the file's order, as
 * [{ text, title }] (one per distinct line). The simulation shows the line when its
 * signal comes (logic::Text); main.js looks the line up here to put it on the card.
 */
export function levelPrompts(level) {
  const out = [];
  for (const o of Array.isArray(level?.objects) ? level.objects : []) {
    if (o?.type !== "text" || typeof o.title !== "string" || !o.title.trim() || typeof o.text !== "string") continue;
    if (!out.some((p) => p.text === o.text)) out.push({ text: o.text, title: o.title.trim() });
  }
  return out;
}

/**
 * Seconds a prompt card is up in full before it shrinks to a strip at the top (it stays
 * there, smaller, until the next prompt): long enough to read, at least PROMPT_READ_S.
 */
export const PROMPT_READ_S = 6;
export const promptReadSeconds = (text) => Math.max(PROMPT_READ_S, 2 + String(text).split(/\s+/).length * 0.3);

/**
 * The prompt card's state, without drawing: `say(line)` shows the level's prompt for that
 * line (returns false for a line that isn't one), `tick(dt)` passes time, `dismiss()`
 * (Enter) shrinks it at once. `card` is { title, text, index, count, compact } or null.
 */
export function promptRun(prompts) {
  let cur = null, shown = 0, small = false;
  return {
    get card() { return cur && { ...cur, compact: small }; },
    say(line) {
      const i = prompts.findIndex((p) => p.text === line);
      if (i < 0) return false;
      cur = { title: prompts[i].title, text: prompts[i].text, index: i, count: prompts.length };
      shown = 0; small = false;
      return true;
    },
    tick(dt) {
      if (!cur || small) return;
      shown += dt;
      if (shown >= promptReadSeconds(cur.text)) small = true;
    },
    dismiss() { if (cur && !small) { small = true; return true; } return false; },
  };
}

const STYLE = `
#tips { position: fixed; left: 50%; top: 15vh; transform: translateX(-50%); z-index: 19; pointer-events: none; display: none;
  min-width: min(30em, 86vw); max-width: min(36em, 92vw); padding: 1em 1.5em 0.9em; color: #eef3f8; background: #08121ce6;
  border: 1px solid #ffd16688; font: 400 clamp(17px, 0.7vw + 10px, 24px)/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px); }
#tips.on { display: block; animation: tips-in 0.25s ease; }
@keyframes tips-in { from { opacity: 0; transform: translate(-50%, -8px); } to { opacity: 1; transform: translateX(-50%); } }
#tips .count { font: 600 0.62em/1.2 ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.2em; text-transform: uppercase; color: #8fd6ff; }
#tips h2 { margin: 0.15em 0 0.2em; font-size: 1.5em; line-height: 1.1; font-weight: 800; text-transform: uppercase; color: #ffd166; }
#tips p { margin: 0; }
#tips .keys { margin-top: 0.7em; font-size: 0.62em; color: #b9c8d8; }
#tips.compact { top: 2.5vh; min-width: 0; padding: 0.45em 1em 0.5em; font-size: clamp(13px, 0.45vw + 8px, 17px); background: #08121cc4; }
#tips.compact h2 { display: inline; margin: 0 0.6em 0 0; font-size: 1em; }
#tips.compact p { display: inline; }
#tips.compact .count, #tips.compact .keys { display: none; }
#tips kbd { font: 600 1em/1 ui-monospace, SFMono-Regular, Menlo, monospace; color: #fff; padding: 0.1em 0.35em; border: 1px solid #8fd6ff88; border-radius: 3px; }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Whether this browser has seen (or skipped) the tips. */
export function tipsDone() {
  try { return globalThis.localStorage?.getItem(TIPS_KEY) === "1"; } catch { return true; }
}
/** Shows the tips again next time (Settings). */
export function resetTips() {
  try { globalThis.localStorage?.removeItem(TIPS_KEY); } catch { /* private mode */ }
}

/**
 * The cards on screen. `keys(id)`, `scheme()`: as tutorialSteps. update(dt, show) each
 * frame (`show`: in play, nothing else over the view); act(id) for each action pressed,
 * look(px) for mouse movement; key(code) for Enter (next) and Backspace (skip), returning
 * whether it took the key. Marks the tips seen when they end.
 */
/** The card's element (#tips), made once: the tips and a level's prompts share it. */
function mountPanel() {
  const had = document.getElementById("tips");
  if (had) return had;
  const style = document.createElement("style");
  style.textContent = STYLE;
  document.head.append(style);
  const root = document.createElement("div");
  root.id = "tips";
  root.setAttribute("role", "status");
  root.setAttribute("aria-live", "polite");
  document.body.append(root);
  return root;
}

export function buildTutorial({ keys, scheme }) {
  const root = mountPanel();
  const steps = tutorialSteps(keys, scheme());
  const run = tutorialRun(steps);
  let drawn = "", looked = 0, showing = false;
  const finish = () => { try { globalThis.localStorage?.setItem(TIPS_KEY, "1"); } catch { /* private mode */ } };
  return {
    get finished() { return run.finished; },
    act(id) { if (showing) run.act(id); },
    look(px) { if (!showing) return; looked += Math.abs(px); if (looked > 240) run.act("look"); },
    key(code) {
      if (!showing || run.finished) return false;
      if (code === "Enter" || code === "NumpadEnter") { run.next(); if (run.finished) finish(); return true; }
      if (code === "Backspace") { run.skip(); finish(); return true; }
      return false;
    },
    update(dt, show) {
      showing = show && !run.finished;
      if (showing) run.tick(dt);
      if (run.finished) { if (drawn !== "end") { finish(); drawn = "end"; root.classList.remove("on"); } return; }
      root.classList.toggle("on", showing);
      if (!showing) return;
      const s = run.step;
      const h = `<div><div class="count">Tip ${run.index + 1} of ${steps.length}</div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>
        <p class="keys"><kbd>Enter</kbd> next &nbsp;·&nbsp; <kbd>Backspace</kbd> skip the tips &nbsp;·&nbsp; Settings can show them again</p></div>`;
      if (h !== drawn) { root.innerHTML = h; drawn = h; }
    },
  };
}

/**
 * A level's prompts on the card. `level`: the level's JSON; `keys(id)` as tutorialSteps.
 * say(line) for each line the level shows (returns whether it went on the card);
 * update(dt, show) each frame; key(code) takes Enter (shrinks the card to its strip).
 */
export function buildPrompts({ level, keys }) {
  const root = mountPanel();
  const run = promptRun(levelPrompts(level));
  let drawn = "", showing = false;
  return {
    say: (line) => run.say(line),
    key(code) {
      if (!showing) return false;
      return (code === "Enter" || code === "NumpadEnter") && run.dismiss();
    },
    update(dt, show) {
      const c = run.card;
      showing = show && !!c;
      if (showing) run.tick(dt);
      root.classList.toggle("on", showing);
      root.classList.toggle("compact", showing && run.card.compact);
      if (!showing) return;
      const h = `<div><div class="count">Station ${c.index + 1} of ${c.count}</div><h2>${esc(c.title)}</h2><p>${esc(fillKeys(c.text, keys))}</p>
        <p class="keys"><kbd>Enter</kbd> hide</p></div>`;
      if (h !== drawn) { root.innerHTML = h; drawn = h; }
    },
  };
}
