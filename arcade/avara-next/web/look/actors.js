// The things the simulation moves that aren't HECTORs or missiles, as Avara drew them:
// Juri Munkki's own models (actors/models.js, made from the DXFs of his MIT source release
// by actors/dxf2actors.py; the grenade and the smart missile are walker/models.js's; see
// NOTICES.md), at their own size, each the BSP its Avara_C actor loads by default:
//   - the guard gun (the level's "turret"): GuardGun.dxf, CGuardActor's kGuardBSP 800. A
//     curved shield in the marker colour round a gun-metal barrel; the whole of it turns
//     and pitches to aim (CGuardActor::PlaceParts: pitch, then heading), about the point
//     its shots leave from;
//   - the UFO: superufo.dxf, CUfo's iShape 808. Its shell in the marker colour, its middle
//     in the other marker colour. It turns to its heading, pitches toward where it is going
//     and rolls into its turns (CUfo::Navigate: roll = -2 × turnRate);
//   - the scout: ScoutCopter.dxf, CScout's kScoutBSP 220, all of it in the team's colour
//     (CScout: ReplaceColor(kMarkerColor, longTeamColor)), spinning (CScout::FrameAction:
//     heading += TURNSPEED a frame);
//   - a pickup: powerup.dxf, CGoody's iShape 240, standing on its base. Avara's levels gave
//     grenade and missile pickups the grenade's and the smart missile's shapes (bspGrenade
//     820, bspMissile 802), and so do we;
//   - a thrown grenade: grenade.dxf (CGrenade: part 820), yellow and red, as the walker
//     carries it;
//   - the HECTOR's plasma shot: missile.dxf, CPlayerMissile's kPlayerMissileBSP 203, three
//     fins 1.25 m long (main.js colours, spins and stretches it).
// Avara replaces two colours in a part it loads with LoadPartWithColors: kMarkerColor with
// the colour the level drew the thing in, and kOtherMarkerColor with its second colour.
// Ours has teams, so the marker colour is the team's (the walkers' shell colour, walker.js
// TEAMS) and the other is a dark graphite, the pen most levels drew in. A pickup's marker
// colour is its item's.
//
// They are painted the way the walker is (walker.js shellMaterial; missile.js): flat faces
// of matt paint lit by the level's lights and lamps, a share of their own colour so they
// never go black, a pale rim on faces seen edge-on and a fine pale line along each face's
// edges. Nothing glows: Avara's don't.
//
// main.js's drawThings places each one where the simulation says and turns it to the
// simulation's heading and pitch; the motion Avara adds on top that the simulation doesn't
// keep (the guard's pivot, the UFO's bank and pitch, the scout's spin) is worked out here,
// in the object's own updateMatrix. Each colour is its own mesh, whose material's
// userData.hex (for the marker colour) is what main.js's shatter shows the slivers in.
import * as THREE from "three/webgpu";
import { attribute, cameraPosition, color as tslColor, dot, float, fwidth, min, mix, normalize, normalWorld, output, positionWorld, smoothstep, vec3, vec4 } from "three/tsl";
import { ACTOR_MODELS } from "./actors/models.js";
import { WALKER_MODELS } from "./walker/models.js";
import { LOOK, TEAMS } from "./walker.js";
import { lampSum } from "./shared.js";
import { FRAME } from "./shatter.js";

const TURN = 2 * Math.PI;
// ----- Avara's numbers -----
const GUARD_PIVOT = 0.8; //   m above the turret's place: where its shots leave (the simulation's centre height for a turret)
const UFO_ROLL = -2; //        CUfo::Navigate: roll = -turnRate << 1
const UFO_ROLL_MAX = 0.08 * TURN; // the most it reaches: kAngleStep a frame against kUfoTurnFriction (0.002 / 0.05 turn) × 2
const UFO_PITCH_MAX = (17 / 360) * TURN; // iPitchRange: how steeply it climbs or dives toward a new spot
const UFO_PITCH_STEP = (0.002 * TURN) / FRAME; // kAngleStep a frame, radians a second
const UFO_SPEED_MIN = 2; //    m/s: below this its pitch eases back to level (CUfo::Navigate, at its spot: goodPitch = pitch / 2)
// CScout: heading += TURNSPEED (0.3944 of a turn) a frame. Its rotor has three blades and
// its body six sides, so at Avara's 15.6 frames a second it is seen to turn 0.0611 of a
// turn a frame (0.3944 − 1/3), about once a second; that is what is drawn.
const SCOUT_SPIN = ((0.3944 - 1 / 3) * TURN) / FRAME;
const GOODY_LIFT = 0.9; //     main.js lifts every pickup this far (and bobs it 0.12 m); powerup.dxf stands on its base instead,
const GOODY_BASE = 0.15; //    this far up, so the bob never sinks it into the floor

// ----- what a face is made of -----
const OTHER = { color: 0x1b1e23, roughness: 0.55, metalness: 0, own: 0.06 }; // kOtherMarkerColor
const GUN = LOOK.KINDS[2]; //  gun metal, as the walker's tubes
const MARKER = { roughness: 0.46, metalness: 0, own: 0.2 }; // as the walker's shell
const NEUTRAL = { shell: 0x8a9099, sheen: 0xd2d8e0 };
const RIM_TINT = 0xdce4ee; //  the rim and edge shade of faces that aren't the marker colour (missile.js)

// ----- geometry: one buffer a colour, per model, shared by every copy -----
/**
 * Splits a model ({ tris, kinds }) into one geometry per colour group: `group(kind)` names
 * the group (null leaves the triangle out). Each triangle keeps its own flat normal and
 * which of its sides are a face's real edges (aEdge, as walker.js and missile.js do).
 */
function split(model, group) {
  const t = model.tris, count = model.kinds.length;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const normals = [], sides = new Map();
  const corner = (f, v) => `${t[f * 9 + v * 3].toFixed(4)},${t[f * 9 + v * 3 + 1].toFixed(4)},${t[f * 9 + v * 3 + 2].toFixed(4)}`;
  const sideKey = (f, v) => [corner(f, v), corner(f, (v + 1) % 3)].sort().join("|");
  for (let f = 0; f < count; f++) {
    const o = f * 9;
    a.set(t[o + 3] - t[o], t[o + 4] - t[o + 1], t[o + 5] - t[o + 2]);
    b.set(t[o + 6] - t[o], t[o + 7] - t[o + 1], t[o + 8] - t[o + 2]);
    normals.push(new THREE.Vector3().crossVectors(a, b).normalize());
    for (let v = 0; v < 3; v++) { const k = sideKey(f, v); if (!sides.has(k)) sides.set(k, []); sides.get(k).push(f); }
  }
  // A side shared with a triangle of the same stuff in the same plane, facing the same
  // way, is the cut across a flat face: no edge line.
  const cut = (f, v) => sides.get(sideKey(f, v)).some((g) => g !== f && model.kinds[g] === model.kinds[f] && normals[g].dot(normals[f]) > 0.999);
  const groups = new Map();
  for (let f = 0; f < count; f++) {
    const key = group(model.kinds[f]);
    if (key == null) continue;
    let G = groups.get(key);
    if (!G) groups.set(key, (G = { pos: [], nor: [], edge: [] }));
    const o = f * 9, n = normals[f], off = [cut(f, 1), cut(f, 2), cut(f, 0)];
    for (let v = 0; v < 3; v++) {
      G.pos.push(t[o + v * 3], t[o + v * 3 + 1], t[o + v * 3 + 2]);
      G.nor.push(n.x, n.y, n.z);
      for (let e = 0; e < 3; e++) G.edge.push(off[e] || e === v ? 1 : 0);
    }
  }
  const out = new Map();
  for (const [key, G] of groups) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(G.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(G.nor, 3));
    g.setAttribute("aEdge", new THREE.Float32BufferAttribute(G.edge, 3));
    g.computeBoundingSphere();
    out.set(key, g);
  }
  return out;
}
const geoCache = new Map();
const geometries = (name, model, group) => {
  if (!geoCache.has(name)) geoCache.set(name, split(model, group));
  return geoCache.get(name);
};

// ----- paint -----
/**
 * walker.js's look for one colour. `team` faces are the marker colour: their edge lines and
 * rim are the team's pale shade and they give off more of their colour far off (against
 * the haze). Theirs and `bright` faces' slivers shine in their colour (userData.hex, read
 * by main.js's shatter); the rest break into dark slivers.
 */
const matCache = new Map();
function paint({ color, sheen = RIM_TINT, roughness, metalness, own, team = false, bright = false }) {
  const key = [color, sheen, roughness, metalness, own, team, bright].join();
  if (matCache.has(key)) return matCache.get(key);
  const L = LOOK;
  const m = new THREE.MeshStandardNodeMaterial({ roughness, metalness });
  const bary = attribute("aEdge", "vec3").toVarying("vActorEdge");
  const toEye = cameraPosition.sub(positionWorld);
  const far = smoothstep(L.EDGE_FAR[0], L.EDGE_FAR[1], toEye.length());
  const px = bary.div(fwidth(bary).max(1e-5));
  const line = float(1).sub(smoothstep(L.EDGE_PX * 0.5, L.EDGE_PX * 1.5, min(px.x, min(px.y, px.z)))).mul(float(1).sub(far)).mul(L.EDGE);
  const c = tslColor(new THREE.Color(color)), pale = tslColor(new THREE.Color(sheen));
  const base = mix(c, mix(c.mul(1.5).add(0.06), pale, team ? 1 : 0.25), line);
  m.colorNode = base;
  const N = normalize(normalWorld);
  const away = float(1).sub(dot(N, normalize(toEye)).abs()).clamp(0, 1);
  const rim = pale.mul(away.pow(3).mul(L.RIM)).mul(mix(1, L.FAR_RIM, far));
  const glowOwn = team ? float(own).add(far.mul(L.FAR_OWN)) : float(own);
  m.emissiveNode = base.mul(glowOwn.add(lampSum(positionWorld, N))).add(rim);
  m.outputNode = vec4(min(output.rgb, vec3(L.CAP)), output.a);
  if (team || bright) m.userData.hex = color;
  matCache.set(key, m);
  return m;
}
/** The marker colour: the team's walker shell, or for any other team `css` (main.js's teamColor), or grey. */
const teamPaint = (team, css) => {
  let T = TEAMS[team];
  if (!T && css) { const c = new THREE.Color(css); T = { shell: c.getHex(), sheen: c.clone().lerp(new THREE.Color(1, 1, 1), 0.55).getHex() }; }
  T ??= NEUTRAL;
  return paint({ ...MARKER, color: T.shell, sheen: T.sheen, team: true });
};
const KIND_PAINT = (k) => LOOK.KINDS[k];

/** A group of meshes, one a colour: `paints` maps a geometry group to its material. */
function assemble(geos, paints) {
  const g = new THREE.Group();
  for (const [key, geo] of geos) {
    const mesh = new THREE.Mesh(geo, paints(key));
    mesh.castShadow = true;
    g.add(mesh);
  }
  return g;
}

// Actor models' kinds (actors/dxf2actors.py): 0 marker, 1 other marker, 2 gun, 3 shot.
const byKind = (k) => k;

// ----- the things -----

/** CGuardActor: GuardGun.dxf, turned and pitched about the point its shots leave from. */
export function guard(team, css) {
  const g = assemble(geometries("guard", ACTOR_MODELS.guard, byKind), (k) => (k === 0 ? teamPaint(team, css) : k === 2 ? paint(GUN) : paint(OTHER)));
  // The model's origin is the gun's pivot; it hangs there in the air, as Avara's does.
  for (const m of g.children) m.position.y = GUARD_PIVOT;
  g.pivot = new THREE.Vector3(0, GUARD_PIVOT, 0);
  g.name = "guard";
  return g;
}

/** CUfo: superufo.dxf, turned by the simulation; banked into its turns and pitched toward where it goes here. */
export function ufo(team, css) {
  const g = assemble(geometries("ufo", ACTOR_MODELS.ufo, byKind), (k) => (k === 0 ? teamPaint(team, css) : paint(OTHER)));
  g.name = "ufo";
  const st = { t: -1, heading: 0, pos: new THREE.Vector3(), roll: 0, pitch: 0 };
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  g.updateMatrix = function () {
    const now = performance.now() / 1000, dt = now - st.t;
    // Once a frame: the floor's mirror draws the scene again in the same frame.
    if (dt > 0.004) {
      if (st.t >= 0 && dt < 0.25) {
        let turn = this.rotation.y - st.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const roll = clamp(UFO_ROLL * (turn / dt) * FRAME, -UFO_ROLL_MAX, UFO_ROLL_MAX);
        st.roll += (roll - st.roll) * Math.min(1, dt / 0.12);
        const vx = (this.position.x - st.pos.x) / dt, vy = (this.position.y - st.pos.y) / dt, vz = (this.position.z - st.pos.z) / dt;
        const flat = Math.hypot(vx, vz);
        const want = flat + Math.abs(vy) < UFO_SPEED_MIN ? st.pitch / 2 : clamp(Math.atan2(vy, Math.max(flat, UFO_SPEED_MIN)), -UFO_PITCH_MAX, UFO_PITCH_MAX);
        st.pitch += clamp(want - st.pitch, -UFO_PITCH_STEP * dt, UFO_PITCH_STEP * dt);
      }
      st.t = now; st.heading = this.rotation.y; st.pos.copy(this.position);
    }
    // CUfo::PlaceParts: roll, then pitch, then heading.
    q.setFromEuler(e.set(-st.pitch, this.rotation.y, st.roll, "YXZ"));
    this.matrix.compose(this.position, q, this.scale);
    this.matrixWorldNeedsUpdate = true;
  };
  return g;
}

// Fixed riding surface over the original spinning ScoutCopter. Match the world-
// aligned SCOUT_DECK_HALF and SCOUT_DECK_TOP in sim/tuning.rs. All trim is flush.
function scoutDeck() {
  const model = { tris: [], kinds: [] };
  function quad(k, a, b, c, d) {
    model.tris.push(...a, ...b, ...c, ...a, ...c, ...d);
    model.kinds.push(k, k);
  }
  function loop(r, y, cut) {
    const t = r - cut;
    return [[-t,y,r],[t,y,r],[r,y,t],[r,y,-t],[t,y,-r],[-t,y,-r],[-r,y,-t],[-r,y,t]];
  }
  let last = loop(.39,.30,.21);
  function band(k,r,y,cut) {
    const next = loop(r,y,cut);
    for (let i=0; i<8; i++) {
      const j = (i+1)%8;
      quad(typeof k === "number" ? k : k(i), last[i],last[j],next[j],next[i]);
    }
    last = next;
  }
  // Team armour, recessed seam, four corner running lights and grip inset.
  band(0,1.03,.34,.22);
  band(1,1.06,.37,.21);
  band(i => i%2 ? 2 : 1,1.06,.405,.21);
  band(0,1.10,.44,.20);
  band(0,1.04,.50,.20);
  band(0,.94,.50,.20);
  band(i => i%2 ? 2 : 0,.90,.50,.20);
  band(0,.81,.50,.20);
  band(1,.77,.494,.20);
  band(i => i%2 ? 1 : 2,.745,.494,.20);
  band(1,.69,.50,.19);
  // Recessed tread grooves leave the centre clear.
  for (const r of [.61,.52,.43]) {
    band(1,r,.50,.17);
    band(1,r-.018,.484,.17);
    band(1,r-.036,.50,.17);
  }
  band(1,.35,.50,.14);
  band(0,.31,.50,.13);
  band(1,.27,.50,.12);
  for (let i=0;i<8;i++) {
    model.tris.push(...last[i],...last[(i+1)%8],0,.5,0);
    model.kinds.push(1);
  }
  // Drive shaft and underside optical pod.
  for (const [k,rt,rb,y,h] of [[1,.17,.13,.21,.19],[1,.34,.24,-.11,.12],[2,.20,.14,-.19,.04]]) {
    const geo = new THREE.CylinderGeometry(rt,rb,h,8).translate(0,y,0).toNonIndexed();
    model.tris.push(...geo.attributes.position.array);
    model.kinds.push(...Array(geo.attributes.position.count/3).fill(k));
  }
  return model;
}
const deck = scoutDeck();
export function scout(team, css) {
  const shell = teamPaint(team, css);
  const mats = [shell, paint({...GUN,color:0x364452,metalness:.48,roughness:.55}),
    paint({color:0xd8faff,roughness:.24,metalness:0,own:1.65,bright:true})];
  const g = assemble(geometries("deck", deck, byKind), k => mats[k]);
  g.name = "scout";
  const rotor = assemble(geometries("scout", ACTOR_MODELS.scout, byKind), () => shell);
  const start = Math.random() * TURN;
  rotor.updateMatrix = function () {
    this.rotation.y = start + performance.now() * .001 * SCOUT_SPIN;
    THREE.Object3D.prototype.updateMatrix.call(this);
  };
  g.add(rotor);
  return g;
}

/** A thrown grenade (and the armed one in your view): grenade.dxf, yellow and red. */
export function grenade() {
  const g = assemble(geometries("grenade", WALKER_MODELS.grenade, byKind), (k) => paint({ ...KIND_PAINT(k), team: false, bright: true }));
  g.name = "grenade";
  return g;
}

/** The HECTOR's plasma shot: missile.dxf's three fins, one side each (main.js draws it from both, in its own colour). */
let plasmaGeo = null, plasmaMat = null;
export function plasma() {
  if (!plasmaGeo) {
    // The converter gives a sheet both sides, one after the other; the shot's material is
    // double-sided, so keep one.
    const M = ACTOR_MODELS.plasma, tris = [];
    for (let f = 0; f < M.kinds.length; f += 2) tris.push(...M.tris.slice(f * 9, f * 9 + 9));
    plasmaGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
    plasmaGeo.computeBoundingSphere();
  }
  return new THREE.Mesh(plasmaGeo, (plasmaMat ??= new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })));
}

/**
 * A pickup. main.js sets its `material` each frame to the item's (one of `items`, in the
 * simulation's item order: shields, energy, grenades, missiles, booster, drone), and that
 * picks the shape: the grenade's and the smart missile's for those, powerup.dxf in the
 * item's colour for the rest. main.js also lifts, bobs and spins it.
 */
export function goody(items) {
  const g = new THREE.Group();
  g.name = "goody";
  const power = new Map(), shapes = [];
  const powerGeos = geometries("goody", ACTOR_MODELS.goody, byKind);
  const shape = (item) => {
    if (item === 2) return (shapes[2] ??= grenade());
    if (item === 3) return (shapes[3] ??= assemble(geometries("missile", WALKER_MODELS.missile, byKind), (k) => paint(KIND_PAINT(k))));
    if (!power.has(item)) {
      const hex = items[item]?.userData.hex ?? 0x8a9099;
      const c = new THREE.Color(hex);
      const s = assemble(powerGeos, (k) => (k === 0 ? paint({ ...MARKER, color: c.getHex(), sheen: c.clone().lerp(new THREE.Color(1, 1, 1), 0.55).getHex(), team: true }) : paint(OTHER)));
      s.position.y = GOODY_BASE - GOODY_LIFT; // on its base, a hand's breadth up
      power.set(item, s);
    }
    return power.get(item);
  };
  let current = null, mat = null;
  Object.defineProperty(g, "material", {
    get: () => mat,
    set(m) {
      if (m === mat) return;
      mat = m;
      const s = shape(Math.max(0, items.indexOf(m)));
      if (s === current) return;
      if (current) current.removeFromParent();
      g.add((current = s));
    },
  });
  return g;
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
