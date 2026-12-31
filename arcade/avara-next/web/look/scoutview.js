// The scout's part of the HUD (ours: Avara's scout had none; see crates/sim/src/scout.rs).
//
// - A small cue at the top of the view, only when it tells you something: FLYING THE SCOUT
//   (with its shields), SCOUT CAMERA while you watch your walker from it (Avara's scout
//   view, with its shields; it says what the scout was ordered to do), and, looking out of
//   your own walker, only for a moment after you give the scout an order (SCOUT STAYS,
//   LEADS, ...). Your own eyes with the scout following is what you'd expect: no cue. It
//   turns red when your walker, standing alone, is hit while you are away flying the scout.
// - The scout's place, when you aren't looking from it and it isn't just following behind
//   you: a small hollow diamond, so you can find it again.
// - What the team's scouts see: a red chevron over each enemy a scout of yours sees, in the
//   red of a sight that is on a target, with its distance once it is far off. One seen now
//   rides on them; one seen a moment ago stays where it was last seen and fades, as the
//   team's memory of it does.
// - Off the screen or behind you, the spotted enemies and your parked scout get an arrow at
//   the screen's edge pointing the way to them.
//
import { project, edgeArrow, label as markLabel } from "./marks.js";

const REMEMBER = 180; // tuning.rs SCOUT_REMEMBER: ticks the team remembers a sighting
const RED = [255, 72, 40]; // hud.js TargetOk
const MODES = ["STAY", "FOLLOW", "LEAD", "LEFT", "RIGHT", "HOME"]; // sim.js SCOUT_MODE
const MODE_WORDS = ["STAYS", "FOLLOWS", "LEADS", "KEEPS LEFT", "KEEPS RIGHT", "GOES HOME"];

export function buildScoutView(display) {
  const { ctx, dpr } = display;
  function chevron(x, y, s, alpha) {
    ctx.beginPath();
    ctx.moveTo(x - s, y - s);
    ctx.lineTo(x, y);
    ctx.lineTo(x + s, y - s);
    ctx.lineTo(x, y - s * 0.45);
    ctx.closePath();
    ctx.lineWidth = 3 * dpr;
    ctx.strokeStyle = `rgba(0,0,0,${0.55 * alpha})`;
    ctx.stroke();
    ctx.fillStyle = `rgba(${RED[0]},${RED[1]},${RED[2]},${0.95 * alpha})`;
    ctx.fill();
  }
  function diamond(x, y, s, rgb) {
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s, y);
    ctx.closePath();
    ctx.lineWidth = 3 * dpr;
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.stroke();
    ctx.lineWidth = 1.5 * dpr;
    ctx.strokeStyle = `rgba(${rgb},0.85)`;
    ctx.stroke();
  }

  let hitUntil = 0, orderUntil = 0, lastMode = null;
  const ORDER_SHOWN = 2500; // ms an order's cue stays, looking out of your walker
  /**
   * camera (after its matrices are updated); alive; third: the view is the scout's,
   * looking back at the walker; scout: Match.scout(me), prev: last
   * tick's, k: how far between them to draw; spotted: Match.spotted(team); hectors: the
   * tick's Map of HECTORs by id; walkerHit: your walker was hit this frame; color: your
   * team's colour as "r,g,b"; bottom: CSS pixels the info panel takes at the bottom.
   */
  function update({ camera, alive, third = false, scout, prev, k, spotted, hectors, walkerHit, color, bottom = 90 }) {

    if (!alive) return;
    const {W,H,scale} = display;
    const now = performance.now();
    if (walkerHit && scout?.flown) hitUntil = now + 1200;
    // A new order (not the scout first coming out, which follows): its cue, for a moment.
    const mode = scout?.out > 0 ? scout.mode : null;
    if (mode !== null && lastMode !== null && mode !== lastMode) orderUntil = now + ORDER_SHOWN;
    lastMode = mode;
    const hit = scout?.flown && now < hitUntil;
    if (scout?.out > 0 && (scout.flown || third || hit || now < orderUntil)) {
      // Plain words: which camera you're looking through, or what the scout is doing.
      const order = "SCOUT " + (MODE_WORDS[scout.mode] ?? "");
      const label = hit ? "YOUR WALKER IS HIT" : scout.flown ? "FLYING THE SCOUT" : third ? "SCOUT CAMERA  ·  " + order : order;
      const x=W/2, y=display.top - 29*scale;
      const top=Math.max(30*scale,y);
      display.plate(x-118*scale,top-13*scale,236*scale,26*scale,hit?"#ff795a":"#8de4ff");
      display.text(label,x,top,15*scale,hit?"#ff795a":"#e9faff","center",210*scale);
      if (scout.flown || third) display.rect(x-118*scale,top+13*scale,228*scale*Math.max(0,Math.min(1,scout.shields/(scout.maxShields||1))),4*scale,"#80ffcb");
    }
    const s = 9 * dpr;
    // Off screen, arrows stop short of the edges, the objective bar and the info panel.
    const inset = { l: 64 * dpr, r: 64 * dpr, t: Math.max(84,display.top), b: (bottom + 56) * dpr };
    const labelled = []; // where distances went, so two marks side by side don't overprint
    // The scout, when you aren't looking from it (except when it's following on behind,
    // where an arrow at the bottom edge would only nag).
    if (scout?.out > 0 && !scout.flown && !third && MODES[scout.mode] !== "FOLLOW") {
      const p = prev && prev.out ? prev.pos : scout.pos;
      const at = [p[0] + (scout.pos[0] - p[0]) * k, p[1] + (scout.pos[1] - p[1]) * k, p[2] + (scout.pos[2] - p[2]) * k];
      const q = project(camera, at[0], at[1], at[2], W, H, inset);
      if (q.on) diamond(q.x, q.y, 0.75 * s, color);
      else {
        edgeArrow(ctx, q.x, q.y, q.angle, 13 * dpr, color, 0.8, dpr);
        diamond(q.x - Math.cos(q.angle) * 15 * dpr, q.y - Math.sin(q.angle) * 15 * dpr, 0.5 * s, color);
      }
    }
    // The enemies the team's scouts see: bigger than before (they were 14 px, lost at 40 m),
    // with the distance once they're far.
    for (const sp of spotted ?? []) {
      const h = hectors.get(sp.id);
      let at;
      if (sp.age < 10 && h) at = [h.x, h.y + h.eye + 1.1, h.z];
      else at = [sp.pos[0], sp.pos[1] + 1.8, sp.pos[2]];
      const q = project(camera, at[0], at[1], at[2], W, H, inset);
      const fade = sp.age < 10 ? 1 : Math.max(0.3, 1 - sp.age / REMEMBER);
      if (q.on) {
        chevron(q.x, q.y, s * 1.1, fade);
        const free = !labelled.some(([x, y]) => Math.abs(x - q.x) < 44 * dpr && Math.abs(y - q.y) < 14 * dpr);
        if (free) labelled.push([q.x, q.y]);
        if (q.d > 20 && free) markLabel(ctx, `${Math.round(q.d)} m`, q.x, q.y - s * 1.75, 10, RED.join(","), 0.9 * fade, dpr);
      } else edgeArrow(ctx, q.x, q.y, q.angle, 15 * dpr, RED.join(","), 0.9 * fade, dpr);
    }
  }
  return { update };
}
