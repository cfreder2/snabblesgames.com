// Avara's HUD, from CAbstractPlayer.c, CGrenade.c, CSmart.c, CStatusDisplay.c and
// CInfoPanel.c (Juri Munkki, MIT; see NOTICES.md). Two parts, as in the shipped original:
//
// - The in-view parts (Avara's hudWorld): the two gun sights, the legs' direction arrow,
//   and the grenade and smart-missile sights. They are 3D parts placed in the world and
//   drawn over the view with the view's own camera. Their shapes are Juri's DXFs
//   (web/look/hud/*.json, made by hud/dxf2hud.py). Here they are projected on the CPU and
//   submitted as triangles in the same GPU pass as the other flight instruments.
// - No status strip across the top. Avara's CStatusDisplay (score, time, messages, energy
//   and shield bars) is dead code in the shipped game, and it repeated what the info
//   panel shows.
// - The info panel (CInfoPanel), a band along the bottom as Avara's sat under its view
//   (so the cockpit's corners end at its top edge instead of running under the roster): the graph of energy, shields and the
//   guns' charge (DrawGrafPanel), the indicator lights for missiles, boosters, grenades
//   and lives (SetIndicatorDisplay), score, lives and time, the console, and the roster
//   (colour box, lit while your sights are on that player (BrightBox); name; score; last
//   message), four to a column so the band stays low enough to show the gun tips. Avara
//   laid this out from a picture in its resource file, which we don't use; the fields
//   are the same.
//
// Avara's frames: a part's local z is forward, y up and x to the left; the world is the
// simulation's (heading 0 faces +z, heading grows toward +x), which the look test uses
// as is. So a part placed with three.js's rotation.y = heading sits as Avara placed it.
import * as THREE from "three/webgpu";

// CAbstractPlayer.h: the sights have a private ambient of 0.4 (SIGHTSAMBIENT) and an
// extra 0, 0.4 (GUNREADYAMBIENT) or 0.8 (GUNFULLAMBIENT) by the gun's charge: a gun that
// can't fire shows a dim sight, a ready one a lit sight, a full one a bright sight.
const SIGHTS_AMBIENT = 0.4, GUN_READY = 0.4, GUN_FULL = 0.8;
// CPlayerMissile.h: PLAYERMISSILESPEED 6 a frame, PLAYERMISSILELIFE 25 frames.
const PLAYER_MISSILE_RANGE = 25 * 6;
const DIR_ARROW_HEIGHT = 0.75; // CAbstractPlayer::LoadHUDParts
const GUN_OFFSET = [0.25, 0, 0.75]; // CAbstractPlayer::StartSystems gunOffset (x mirrored for the other gun)
const SMART_AT = [0, 0.45, 0.6]; // CSmart::PlaceParts
// Colours: off target green, on target red, the grenade's sight yellow with a red top,
// the missile's sight red and yellow, the direction arrow pale (it sits about 2 m ahead of
// the eye at the top of the view: solid, it hid what you were aiming at; too faint, it was
// lost against the sky).
const COLORS = {
  TargetOff: [[70, 236, 110]], TargetOk: [[255, 72, 40]], grenadeSight: [[255, 232, 48]], "GrenadeSight-top": [[255, 64, 36]],
  SmartSight: [[255, 64, 36], [255, 64, 36], [255, 232, 48], [255, 232, 48]], SmartHairs: [[255, 64, 36]], DirInd: [[214, 224, 240]],
};
// How each kind of part is drawn: the arrow a light fill and a clear outline over a faint
// dark halo, the sights solid with a dark halo, so they read first over any background.
const DIR_STYLE = { fill: 0.22, edge: "rgba(236,242,252,0.82)", width: 1.4, halo: 0.3 };
// Ours: the legs' heading, always in sight. Avara's arrow sits ahead of the legs, so it
// leaves the view when the head turns far round or looks up, and then nothing says which
// way W walks. A small dial just above the info panel, in the middle, says it: seen from
// above, with where you look always up (the tick at the top), the legs (Avara's arrow from
// above, between two feet) turn to where they point, inside an arc of how far the head can
// turn either way from them (Avara's maxYaw, 120 degrees). Near that limit it goes amber.
// Hidden in scout view and while you're dead.
const LEGS_R = 17, LEGS_GAP = 10; // CSS px: the dial's radius, and its gap above the panel
const MAX_YAW = (120 * Math.PI) / 180, WARN_YAW = (100 * Math.PI) / 180;
const LEGS_PALE = [214, 224, 240], LEGS_WARN = [255, 184, 77];

const SIGHT_NAMES = new Set(["TargetOff", "TargetOk", "SmartSight", "SmartHairs", "grenadeSight", "GrenadeSight-top"]);
// Ours: a gun's line on a teammate. Friendly fire is always on, so the sight says so, but
// in a pale blue, not the red of a target.
const FRIEND = [[150, 222, 255]];
// Ours: a sight is never drawn nearer than this. Avara draws it where the gun's line meets
// something, so against a wall a 1 m bracket filled half the view; nearer than this it
// stays this far out, on the gun's line, and goes faint (the line is blocked close by).
const SIGHT_NEAREST = 7;
// Ours: a throw that comes down nearer than GRENADE_BLOCKED is stopped by something close
// by: its sight is drawn small and faint.
const GRENADE_BLOCKED = 5;
// Ours, the "arrow" setting's default: the legs' arrow on the ground, one flat chevron
// GROUND_AHEAD m ahead of the feet, pointing where the legs walk. Brought nearer when
// something stands in the way (view.legsClear), and not drawn nearer than GROUND_NEAREST.
// "overhead" draws Avara's arrow instead.
const GROUND_AHEAD = 6, GROUND_NEAREST = 2;
const GROUND_ARROW = {
  name: "GroundArrow",
  faces: [
    [[0, 0, 0.6], [0, 0, 0.32], [-0.8, 0, -0.45], [-0.8, 0, -0.18]],
    [[0, 0, 0.6], [0.8, 0, -0.18], [0.8, 0, -0.45], [0, 0, 0.32]],
  ].map((f) => f.map((p) => new THREE.Vector3(...p))),
};

export async function buildHud(display) {
  const names = ["DirInd", "TargetOk", "TargetOff", "grenadeSight", "GrenadeSight-top", "SmartSight", "SmartHairs"];
  const models = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await (await fetch(new URL(`./hud/${n}.json`, import.meta.url))).json()])));
  for (const n of names) { models[n].name = n; models[n].faces = models[n].faces.map((f) => f.map((p) => new THREE.Vector3(...p))); }

  const { ctx, dpr } = display;
  let W,H;
  // Placements: an Object3D per part, never drawn, only for its matrix.
  const head = new THREE.Object3D();
  const place = () => new THREE.Object3D();
  const dirArrow = place(), groundArrow = place();
  const sights = [0, 1].map(() => place());
  head.add(...sights);
  const grenadeSight = place();
  const smartSight = place(), smartHairs = place();
  head.add(smartSight, smartHairs);

  let draws = []; // [{ model, matrix, light }]
  let camera = null;
  let legsTurn = null; // the legs' heading less the view's (rad), or null: no dial
  let panelH = 90, bottom = null, dial = true;
  const w = new THREE.Vector3();
  const headInv = new THREE.Matrix4();

  /**
   * hud: Match.hud(slot). view: { camera (the one the scene is drawn with), head [x,y,z]
   * (the head part's origin: the simulation's eye; the camera sits 0.25 above it),
   * yaw (the head's heading, rad), pitch (rad, up), heading (the legs'), feet [x,y,z]
   * (Avara's location), scouting, grenade (Match.grenadeSight for this frame's head, or
   * null), friendAt (optional: whether a world point is on a teammate), bottom (optional:
   * CSS px kept clear at the bottom, under the legs' dial; else the info panel's height),
   * third (optional: the Shooter scheme's camera over the shoulder: the sights are drawn as
   * in scout view, where they are in the world, and the legs' arrow is hidden, but the
   * legs' dial stays), dial (optional, default true: false hides the separate legs
   * dial when the radar already shows heading) }.
   */
  function update(hud, view) {
    camera = view.camera;
    bottom = view.bottom ?? null;
    dial = view.dial ?? true;
    draws = [];
    legsTurn = null;
    if (!hud || !hud.alive) return;
    if (!view.scouting) legsTurn = Math.atan2(Math.sin(view.heading - view.yaw), Math.cos(view.heading - view.yaw));
    // The head part, turned as the head is (a model faces +z, so a positive turn about x
    // tips it down).
    head.position.set(view.head[0], view.head[1], view.head[2]);
    head.rotation.set(-view.pitch, view.yaw, 0, "YXZ");
    head.updateMatrixWorld(true);

    // PlaceHUDParts: the legs' arrow, 0.75 above the feet, turned to the legs' heading;
    // hidden in scout view and over the shoulder.
    const legsArrow = view.legsArrow ?? "overhead";
    if (!view.scouting && !view.third && legsArrow === "overhead") {
      dirArrow.position.set(view.feet[0], view.feet[1] + DIR_ARROW_HEIGHT, view.feet[2]);
      dirArrow.rotation.set(0, view.heading, 0);
      dirArrow.updateMatrixWorld(true);
      draws.push({ model: models.DirInd, matrix: dirArrow.matrixWorld, light: 1, style: DIR_STYLE, under: true });
    }
    if (!view.scouting && !view.third && legsArrow === "ground") {
      const far = Math.min(GROUND_AHEAD, (view.legsClear ?? Infinity) - 0.8);
      if (far >= GROUND_NEAREST) {
        // On the ground where it lies, and tipped with it: up or down a ramp the ground ahead
        // isn't at the feet's height (level with the feet, it was under the ramp).
        const sx = Math.sin(view.heading), sz = Math.cos(view.heading), f = view.feet;
        const at = (d) => view.groundAt?.(f[0] + sx * d, f[2] + sz * d, f[1] + d * 0.7 + 0.5) ?? f[1];
        const y = at(far), slope = Math.atan2(at(far + 0.7) - at(far - 0.7), 1.4);
        groundArrow.position.set(f[0] + sx * far, y + 0.06, f[2] + sz * far);
        groundArrow.rotation.set(-slope, view.heading, 0, "YXZ");
        groundArrow.updateMatrixWorld(true);
        draws.push({ model: GROUND_ARROW, matrix: groundArrow.matrixWorld, light: 1, style: DIR_STYLE, under: true, color: COLORS.DirInd });
      }
    }

    if (hud.armed === 1) {
      // CGrenade::ShowTarget: the sight lies where the throw would land, turned along the
      // last 5-frame stretch of the flight. The simulation flies the throw with its own
      // maths from the head as drawn this frame (view.grenade, Match.grenadeSight), so the
      // sight moves with the view and sits where the grenade will come down; the tick's
      // own answer (from the head a tick ago) only stands in when that is missing.
      const g = view.grenade ?? { at: hud.grenadeAt, dir: hud.grenadeDir };
      const at = g.at, dir = { x: g.dir[0], y: g.dir[1], z: g.dir[2] };
      const blocked = Math.hypot(at[0] - view.head[0], at[1] - view.head[1], at[2] - view.head[2]) < GRENADE_BLOCKED;
      grenadeSight.position.set(at[0], at[1], at[2]);
      grenadeSight.rotation.set(Math.atan2(-dir.y, Math.hypot(dir.x, dir.z)), Math.atan2(dir.x, dir.z), 0, "YXZ");
      grenadeSight.scale.setScalar(blocked ? 0.5 : 1);
      grenadeSight.updateMatrixWorld(true);
      draws.push({ model: models.grenadeSight, matrix: grenadeSight.matrixWorld, light: 1, near: blocked });
      draws.push({ model: models["GrenadeSight-top"], matrix: grenadeSight.matrixWorld, light: 1, near: blocked });
      return;
    }
    if (hud.armed === 2) {
      // CSmart::ShowTarget: the sight sits on the missile's line, 0.25 short of what the
      // line meets (at most 60 when it meets nothing); the hairs sit on the locked target.
      const dist = hud.smartDist - 0.25;
      if (dist > 0) {
        smartSight.position.set(SMART_AT[0], SMART_AT[1], SMART_AT[2] + dist);
        smartSight.updateMatrixWorld(true);
        draws.push({ model: models.SmartSight, matrix: smartSight.matrixWorld, light: 1 });
      }
      if (hud.lock && hud.lockLine > 0) {
        // Only while the missile's line reaches the target (within 160, nothing between):
        // on that line, 0.25 short of where it meets the target's surface.
        const from = w.set(...SMART_AT).applyMatrix4(head.matrixWorld).clone();
        const to = new THREE.Vector3(...hud.lockAt);
        const d = to.distanceTo(from);
        if (d > 0) {
          const p = from.lerp(to, Math.max(0, (hud.lockLine - 0.25) / d));
          headInv.copy(head.matrixWorld).invert();
          smartHairs.position.copy(p.applyMatrix4(headInv));
          smartHairs.updateMatrixWorld(true);
          draws.push({ model: models.SmartHairs, matrix: smartHairs.matrixWorld, light: 1 });
        }
      }
      return;
    }
    // The two gun sights: on each gun's line at the distance its ray met something (a
    // quarter of the gun's range when it met nothing), 0.1 further in the cockpit, 0.2
    // nearer in scout view. The second gun's sight is turned 180° (PreFlipZ).
    for (let i = 0; i < 2; i++) {
      const g = hud.gunHit[i];
      let dist = g.dist;
      if (!(dist > 0)) dist = PLAYER_MISSILE_RANGE / 4;
      const friend = g.target && g.dist > 0 && view.friendAt?.(gunPoint(i, g.dist));
      const near = dist < SIGHT_NEAREST;
      dist = Math.max(dist, SIGHT_NEAREST) + (view.scouting || view.third ? -0.2 : 0.1);
      const s = sights[i];
      s.position.set(i ? GUN_OFFSET[0] : -GUN_OFFSET[0], GUN_OFFSET[1], GUN_OFFSET[2] + dist);
      s.rotation.set(0, 0, i ? Math.PI : 0);
      s.updateMatrixWorld(true);
      const e = hud.guns[i];
      const light = SIGHTS_AMBIENT + (e < hud.activeGun ? 0 : e < hud.fullGun ? GUN_READY : GUN_FULL);
      if (friend) draws.push({ model: models.TargetOff, matrix: s.matrixWorld, light, color: FRIEND, near });
      else draws.push({ model: g.target ? models.TargetOk : models.TargetOff, matrix: s.matrixWorld, light, near });
    }
  }

  // ----- drawing: each face clipped at the near plane, projected, filled and outlined -----
  const vp = new THREE.Vector3();
  function render() {
    W = display.W; H = display.H;
    if (legsTurn !== null && dial) drawLegs(legsTurn);
    if (!camera || !draws.length) return;
    const near = camera.near, view = camera.matrixWorldInverse, proj = camera.projectionMatrix.elements;
    ctx.lineJoin = "round";
    // The legs' arrow stands out in the world, so it goes under the visor's instruments
    // (display.under); the sights stay over everything.
    for (const d of draws) (d.under && display.under ? display.under : (f) => f())(() => {
      const cols = d.color ?? COLORS[d.model.name];
      const faint = d.near ? 0.35 : 1;
      const sight = SIGHT_NAMES.has(d.model.name);
      d.model.faces.forEach((face, fi) => {
        // into view space
        const pts = face.map((p) => vp.copy(p).applyMatrix4(d.matrix).applyMatrix4(view).toArray());
        const clipped = clipNear(pts, near);
        if (clipped.length < 3) return;
        ctx.beginPath();
        for (let k = 0; k < clipped.length; k++) {
          const [x, y, z] = clipped[k];
          const cx = proj[0] * x + proj[4] * y + proj[8] * z + proj[12];
          const cy = proj[1] * x + proj[5] * y + proj[9] * z + proj[13];
          const cw = proj[3] * x + proj[7] * y + proj[11] * z + proj[15];
          const sx = ((cx / cw + 1) / 2) * W, sy = ((1 - cy / cw) / 2) * H;
          if (k) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
        }
        ctx.closePath();
        const base = cols[Math.min(fi, cols.length - 1)];
        if (d.style) {
          ctx.fillStyle = shade(base, d.light, d.style.fill);
          ctx.fill();
          if (d.style.halo) {
            ctx.lineWidth = 3 * Math.max(1, dpr);
            ctx.strokeStyle = `rgba(0,0,0,${d.style.halo})`;
            ctx.stroke();
          }
          ctx.lineWidth = Math.max(1, d.style.width * dpr);
          ctx.strokeStyle = d.style.edge;
          ctx.stroke();
          return;
        }
        if (sight) {
          // A dark halo under the sight, so it holds on a bright wall or the sky.
          ctx.lineWidth = 3.5 * Math.max(1, dpr);
          ctx.strokeStyle = `rgba(0,0,0,${0.55 * faint})`;
          ctx.stroke();
        }
        ctx.fillStyle = shade(base, d.light, (sight ? 0.95 : 0.82) * faint);
        ctx.fill();
        ctx.lineWidth = (sight ? 1.5 : 1) * Math.max(1, dpr);
        ctx.strokeStyle = shade(base, d.light + 0.35, d.near ? 0.7 : 1);
        ctx.stroke();
      });
    });
  }

  /** The legs' dial: `turn` is the legs' heading less the view's (rad; positive, to the left). */
  function drawLegs(turn) {
    if (bottom !== null) panelH = bottom;
    else panelH = display.bottom;
    const s = dpr, r = LEGS_R * s;
    const cx = W / 2, cy = H - (panelH + LEGS_GAP + LEGS_R + 6) * s;
    const warn = Math.min(1, Math.max(0, (Math.abs(turn) - WARN_YAW) / (MAX_YAW - WARN_YAW)));
    const rgb = LEGS_PALE.map((c, i) => Math.round(c + (LEGS_WARN[i] - c) * warn)).join(",");
    ctx.origin(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, r + 6 * s, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(5,8,12,0.45)";
    ctx.fill();
    ctx.lineWidth = s;
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.stroke();
    // Seen from above with the view up, a heading to the left of the view is turned
    // anticlockwise (the canvas turns clockwise).
    ctx.origin(cx, cy, -turn);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2 - MAX_YAW, -Math.PI / 2 + MAX_YAW);
    ctx.lineWidth = 1.5 * s;
    ctx.strokeStyle = `rgba(${rgb},${0.3 + 0.35 * warn})`;
    ctx.stroke();
    // The feet, and between them Avara's arrow from above: the way W walks.
    ctx.beginPath();
    for (const x of [-8, 8]) { ctx.moveTo(x * s, -2 * s); ctx.lineTo(x * s, 7 * s); }
    ctx.lineWidth = 2 * s;
    ctx.strokeStyle = `rgba(${rgb},0.55)`;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -11 * s);
    ctx.lineTo(5.5 * s, 4 * s);
    ctx.lineTo(0, 0);
    ctx.lineTo(-5.5 * s, 4 * s);
    ctx.closePath();
    ctx.fillStyle = `rgba(${rgb},0.9)`;
    ctx.fill();
    ctx.origin();
    // Where you look: always up.
    ctx.beginPath();
    ctx.moveTo(cx, cy - r - 4.5 * s);
    ctx.lineTo(cx - 3.5 * s, cy - r + 1.5 * s);
    ctx.lineTo(cx + 3.5 * s, cy - r + 1.5 * s);
    ctx.closePath();
    ctx.fillStyle = "rgba(233,238,246,0.9)";
    ctx.fill();
  }

  /** Where gun i's line of fire is `dist` out, in the world (after update). */
  function gunPoint(i, dist) {
    return new THREE.Vector3(i ? GUN_OFFSET[0] : -GUN_OFFSET[0], GUN_OFFSET[1], GUN_OFFSET[2] + dist).applyMatrix4(head.matrixWorld);
  }
  return { update, render, gunPoint };
}

/** A colour lit by Avara's ambient: dim below 1, toward white above it. */
function shade([r, g, b], light, alpha) {
  const k = Math.min(light, 1), over = Math.max(0, Math.min(light, 1.5) - 1) * 0.6;
  const f = (c) => Math.round(c * k + (255 - c) * over);
  return `rgba(${f(r)},${f(g)},${f(b)},${alpha})`;
}

/** Sutherland–Hodgman against the near plane (view space looks down -z). */
function clipNear(pts, near) {
  const out = [], zc = -near;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ain = a[2] <= zc, bin = b[2] <= zc;
    if (ain) out.push(a);
    if (ain !== bin) {
      const t = (zc - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, zc]);
    }
  }
  return out;
}

// Classic's graph, inventory lamps, console and roster share the HUD batch.
export function buildInfoPanel(d) {
  const lines=[], bright=new Map(), messages=new Map();
  function line(value) {
    let row="";
    for (const word of String(value).split(/\s+/)) {
      if (row && row.length+word.length>=40) { lines.push(row); row=""; }
      row=(row+" "+word).trim();
    }
    lines.push(row);
    if (lines.length>5) lines.splice(0,lines.length-5);
  }
  function update(h,roster,dt,opts) {
    const {W,H,bottom,scale:s,ctx}=d;
    const y=H-bottom, unit=Math.min(s,W/990);
    d.rect(0,y,W,bottom,"#030c19",.94);
    d.rect(0,y,W,1,"#72caff");
    const w=115*unit,g=70*unit;
    ctx.origin(12*unit,y+9*s);
    d.rect(12*unit,y+9*s,w,g,"#14314b");
    function polygon(color,points) {
      ctx.beginPath();ctx.moveTo(...points[0]);
      for (const p of points.slice(1)) ctx.lineTo(...p);
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
    }
    if (h.alive) {
      const e=g*Math.sqrt(clamp01(h.energy/h.maxEnergy)), a=g*Math.sqrt(clamp01(h.shields/h.maxShields));
      const l=g*(1-clamp01(h.guns[1]/h.fullGun))/2,r=g*(1+clamp01(h.guns[0]/h.fullGun))/2;
      polygon("#34c759",[[0,0],[0,e],[e,e]]);
      polygon("#4c8dff",[[w,g],[w,g-a],[w-a,g]]);
      polygon("#ed6049",[[l,l],[w-g+l,l],[w-g+r,r],[r,r]]);
    }
    ctx.origin();
    const t=Math.floor(opts.time??h.time), time=[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(n=>String(n).padStart(2,"0")).join(":");
    d.text(time,12*unit,y+89*s,14*s);
    d.text(Math.round(h.score)+" PTS",130*unit,y+89*s,14*s,"#ffe18a","right",60*unit);
    [["MISSILES",h.missiles],["GRENADES",h.grenades],["BOOST",h.boosters],["LIVES",h.lives]].forEach(([name,n],i)=>{
      const yy=y+(18+i*21)*s;
      d.text(name,144*unit,yy,14*s,"#a1daf9","left",64*unit);
      for(let j=0;j<4;j++) d.rect((215+j*11)*unit,yy-4*unit,8*unit,8*unit,j<(i===1?Math.ceil(n/2):n)?"#8fdcff":"#26415b");
      d.text(n<0?"∞":n,281*unit,yy,15*s,"#fff","right",20*unit);
    });
    lines.forEach((v,i)=>d.text(v,298*unit,y+(15+i*18)*s,14*s,"#cfedff","left",259*unit));
    for (const [k,t] of bright) if (t<=dt) bright.delete(k); else bright.set(k,t-dt);
    const cols=Math.ceil(roster.length/4)||1, width=(W-578*unit)/cols;
    roster.forEach((p,i)=>{
      const x=570*unit+width*Math.floor(i/4), yy=y+(17+(i%4)*23)*s;
      d.rect(x,yy-5*s,9*s,10*s,bright.has(p.slot)?"#fff":p.color);
      d.text(p.name,x+14*s,yy,14*s,p.color,"left",width*.42);
      d.text(p.score+"  /  "+p.kills,x+width*.48,yy,14*s,"#fff","left",width*.25);
      d.text(messages.get(p.slot)??"",x+width*.74,yy,12*s,"#a8d9fa","left",width*.24);
    });
  }
  return {line,update,brighten:slot=>bright.set(slot,1),message:(slot,str)=>messages.set(slot,str)};
}
const clamp01 = v => Math.max(0,Math.min(1,v||0));
