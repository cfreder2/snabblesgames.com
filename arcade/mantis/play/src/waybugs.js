/*
 * A few bugs that show the way across. Wherever there is water (or acid, or lava) to
 * cross, now and then (one in 1200 at most) a calm gnat hovers low over a foothold (a lily
 * pad, the near end of an islet or bank; not a puffball, which shows the way itself and
 * wants a clean bounce), unless another bug is already near it: the way, outlined here and
 * there by prey, not a line to chain over it. Low, so it is taken once you have landed
 * (a catch in the air throws you, and mid-hop that threw you off your line).
 * Added to a level when it is built (main.js), so they are part of its version.
 */
import { makeBug } from './bugs.js';

function footholds(w) {
  const out = [], wet = x => !!w.waterAt && w.waterAt(x) !== null;
  for (const pl of w.plants) {
    if (pl.decor) continue;
    if (pl.kind === 'pad') { const n = pl.nodes[pl.chains[0].nodes[0]]; out.push({ x: n.x, y: n.y }); continue; }
  }
  if (w.ground) for (const ch of w.ground.chains) {
    const p = ch.poly;
    if (!p || p.cloud || p.length < 2 || !wet(p[0][0] - 50)) continue;
    const top = p.find(([, y], i) => i > 0 && y <= 6) || p[1];
    out.push({ x: top[0] + 50, y: top[1] });
  }
  return out.sort((a, b) => a.x - b.x);
}

export function addWayBugs(w) {
  if (!w.waterAt) return;
  const spots = footholds(w);
  // now and then: one at most every 1200 along, where no prey is already near
  let n = 0, last = -1e9;
  for (const f of spots) {
    // low over it, where you take it once you have landed: a catch in the air throws you,
    // and taken in the middle of a hop it threw you off your line
    const x = f.x, y = f.y - 34;
    if (x - last < 1200) continue;
    if (w.bugs.some(b => Math.hypot(b.x - x, b.y - y) < 200)) continue;
    w.bugs.push(makeBug('gnat', x, y, { calm: true, way: true }));
    last = x; n++;
  }
  return n;
}
