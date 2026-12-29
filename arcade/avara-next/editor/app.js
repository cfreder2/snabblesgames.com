// The review page: fly through a level, pick things, move/turn/size them with a gizmo,
// edit every property, see agents' edits arrive live, leave notes, run the harness, play.
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { LevelView, tick } from "./scene.js";
import { Inspector, setTextures } from "./inspector.js";
import { Library } from "./library.js";
import { renderLogic } from "./logic.js";
import { esc, safeColor } from "./esc.js";
import { HOSTED, apiGet, postTool, listen, gameUrl } from "./where.js";

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const SHOT = q.has("shot");
const AUTHOR = "person";
const DEG = Math.PI / 180;

// ---------------- server ----------------
const api = {
  get: apiGet,
  async tool(name, args) {
    // While the page's own writes are in flight, a reload would show the level from before
    // them (and a form built from it would write old values back): reload once they land.
    state.pending++;
    try {
      const j = await postTool(name, args, AUTHOR);
      if (!j.ok) throw new Error(j.error);
      if (j.result?.version) {
        state.myVersions.add(j.result.version);
        if (args?.level) state.wrote[args.level] = Math.max(state.wrote[args.level] ?? 0, j.result.version);
      }
      return j.result;
    } finally {
      if (--state.pending === 0 && state.reloadAfter) { state.reloadAfter = false; reload().catch(() => {}); }
    }
  },
};

const state = {
  levels: [], level: null, lv: null, version: 0, sel: [], mode: "select", schema: null, patterns: null,
  selectionRevision: 0, myVersions: new Set(), notes: [], canUndo: 0, canRedo: 0, noteMode: false,
  pathPt: null, // { id, i }: a mover path point picked for the gizmo
  measure: null, // { a: Vector3 | null } while measuring
  pending: 0, reloadAfter: false, wrote: {}, // the page's own writes in flight, and the last version each level got from them
};
window.__avn = state; // for tests

function toast(msg, err = false, ms = 3500) {
  const t = $("#toast");
  t.textContent = msg; t.className = err ? "err" : ""; t.style.display = "block";
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.style.display = "none"; }, ms);
}
async function act(name, args, quiet = false) {
  try { const r = await api.tool(name, { level: state.level, ...args }); if (!quiet && r?.warnings?.length) toast(r.warnings.join("; ")); return r; }
  catch (e) { toast(e.message, true, 6000); throw e; }
}

// ---------------- three ----------------
const wrap = $("#canvas-wrap");
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: SHOT });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = "absolute";
labelRenderer.domElement.style.inset = "0";
labelRenderer.domElement.style.pointerEvents = "none";
wrap.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const persp = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
const ortho = new THREE.OrthographicCamera(-50, 50, 50, -50, -1000, 2000);
let camera = persp;
const view = new LevelView(scene);

// The fly camera: position + yaw/pitch (yaw 0 looks toward -z, as the game's ?cam does).
const cam = { pos: new THREE.Vector3(0, 30, 60), yaw: 0, pitch: -25 * DEG, topZoom: 60, topCenter: new THREE.Vector3(), mode: "persp" };
window.__avnCam = cam; // for tests
window.__avnApplyCam = () => applyCam(); // for scripts that move the camera (tools/promo)
function applyCam() {
  if (cam.mode === "top") {
    const w = wrap.clientWidth, h = wrap.clientHeight, a = w / h;
    ortho.left = -cam.topZoom * a; ortho.right = cam.topZoom * a; ortho.top = cam.topZoom; ortho.bottom = -cam.topZoom;
    ortho.position.set(cam.topCenter.x, 500, cam.topCenter.z);
    ortho.up.set(0, 0, -1);
    ortho.lookAt(cam.topCenter.x, 0, cam.topCenter.z);
    ortho.updateProjectionMatrix();
    camera = ortho;
  } else {
    persp.position.copy(cam.pos);
    persp.rotation.set(cam.pitch, cam.yaw, 0, "YXZ");
    camera = persp;
  }
  gizmo.camera = camera;
}
function forward() { return new THREE.Vector3(-Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(cam.yaw) * Math.cos(cam.pitch)); }
function lookAt(target, from) {
  if (from) cam.pos.copy(from);
  const d = new THREE.Vector3().subVectors(target, cam.pos);
  cam.yaw = Math.atan2(-d.x, -d.z);
  cam.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
}
function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false);
  labelRenderer.setSize(w, h);
  persp.aspect = w / h; persp.updateProjectionMatrix();
  applyCam();
}
new ResizeObserver(resize).observe(wrap);

// ---------------- gizmo ----------------
const gizmo = new TransformControls(persp, renderer.domElement);
const gizmoHelper = gizmo.getHelper();
scene.add(gizmoHelper);
const proxy = new THREE.Object3D();
scene.add(proxy);
let dragStart = null;
gizmo.addEventListener("dragging-changed", (e) => {
  if (e.value) {
    if (state.pathPt) { dragStart = { pos: proxy.position.clone(), handle: pathHandle(), path: true }; return; }
    dragStart = { pos: proxy.position.clone(), quat: proxy.quaternion.clone(), scale: proxy.scale.clone(), objs: state.sel.map((id) => { const it = view.items.get(id); return it ? { it, pos: it.obj.position.clone(), quat: it.obj.quaternion.clone(), scale: it.obj.scale.clone() } : null; }).filter(Boolean) };
  } else if (dragStart) commitDrag();
});
gizmo.addEventListener("objectChange", () => {
  if (!dragStart) return;
  if (dragStart.path) { { const h = dragStart.handle; if (h) h.position.copy(h.parent.worldToLocal(proxy.position.clone())); } showCoords(`path point ${state.pathPt.i} ${fmtV(proxy.position)}`); return; }
  // Preview: carry the selected objects with the proxy.
  const dp = new THREE.Vector3().subVectors(proxy.position, dragStart.pos);
  const dq = proxy.quaternion.clone().multiply(dragStart.quat.clone().invert());
  const ds = new THREE.Vector3(proxy.scale.x / dragStart.scale.x, proxy.scale.y / dragStart.scale.y, proxy.scale.z / dragStart.scale.z);
  for (const o of dragStart.objs) {
    const rel = o.pos.clone().sub(dragStart.pos).multiply(ds).applyQuaternion(dq);
    o.it.obj.position.copy(dragStart.pos).add(rel).add(dp);
    o.it.obj.quaternion.copy(dq).multiply(o.quat);
    o.it.obj.scale.copy(o.scale).multiply(ds);
  }
  showCoords(`${gizmo.mode} ${fmtV(proxy.position)}`);
});
const round = (v, s) => (s > 0 ? Math.round(v / s) * s : v);
const r3 = (v) => Math.round(v * 1000) / 1000;
const fmtV = (v) => `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`;

async function commitDrag() {
  const st = dragStart; dragStart = null;
  const ids = [...state.sel];
  try {
    if (st.path) {
      const { id, i } = state.pathPt;
      const t = view.items.get(id)?.t;
      if (!t?.path?.[i]) return;
      const snap = Number($("#snap").value) || 0;
      const path = t.path.map((q) => [...q]);
      path[i] = [r3(round(proxy.position.x, snap)), r3(Math.max(0, round(proxy.position.y, snap))), r3(round(proxy.position.z, snap))];
      if (path[i].some((v, k) => v !== t.path[i][k])) await act("update", { id, fields: { path } });
      else await reload();
      return;
    }
    if (gizmo.mode === "translate") {
      const d = new THREE.Vector3().subVectors(proxy.position, st.pos);
      if (d.lengthSq() > 1e-8) await act("transform", { ids, move: [r3(d.x), r3(d.y), r3(d.z)] });
    } else if (gizmo.mode === "rotate") {
      const props = ids.filter((id) => view.items.get(id)?.kind === "prop");
      if (ids.length === 1 && props.length === 1) {
        const e = new THREE.Euler().setFromQuaternion(view.items.get(ids[0]).obj.quaternion, "YXZ");
        const snap = (a) => r3(((Math.round((a / DEG) / 5) * 5) % 360 + 360) % 360);
        await act("update", { id: ids[0], fields: { yaw: snap(e.y), pitch: snap(e.x) || null, roll: snap(e.z) || null } });
      } else {
        const e = new THREE.Euler().setFromQuaternion(proxy.quaternion.clone().multiply(st.quat.clone().invert()), "YXZ");
        // Solids turn to any angle (yaw); doors, structures, crates, zones and movers in 90° steps.
        const boxy = ids.some((id) => { const it = view.items.get(id); return it && ["door", "structure", "crate", "site", "zone", "mover"].includes(it.t.type); });
        let deg = e.y / DEG;
        deg = boxy ? Math.round(deg / 90) * 90 : Math.round(deg / 5) * 5;
        if (deg) await act("transform", { ids, rotate: deg, pivot: [r3(st.pos.x), r3(st.pos.z)] });
      }
    } else if (gizmo.mode === "scale") {
      const s = [proxy.scale.x / st.scale.x, proxy.scale.y / st.scale.y, proxy.scale.z / st.scale.z];
      if (ids.length === 1 && view.items.get(ids[0])?.kind !== "prop") {
        // One box: set its size directly, rounded to the snap.
        const it = view.items.get(ids[0]); const t = it.t;
        const snap = Number($("#snap").value) || 0;
        const f = {};
        for (const [k, sk] of [["w", s[0]], ["h", s[1]], ["d", s[2]]]) if (t[k] !== undefined && Math.abs(sk - 1) > 1e-4) f[k] = Math.max(snap || 0.05, r3(round(t[k] * sk, snap)));
        if (t.r !== undefined && (Math.abs(s[0] - 1) > 1e-4 || Math.abs(s[2] - 1) > 1e-4)) f.r = Math.max(0.1, r3(round(t.r * Math.max(s[0], s[2]), snap)));
        if (Object.keys(f).length) await act("update", { id: ids[0], fields: f });
        else await reload();
      } else if (s.some((v) => Math.abs(v - 1) > 1e-4)) {
        await act("transform", { ids, scale: s.map(r3), pivot: [r3(st.pos.x), r3(st.pos.z)] });
      }
    }
  } catch { await reload(); }
}

/** The handle mesh of the picked mover path point, if any. */
function pathHandle() {
  const pp = state.pathPt; if (!pp) return null;
  let h = null;
  view.items.get(pp.id)?.obj.traverse((o) => { if (o.userData.pathPoint === pp.i) h = o; });
  return h;
}

function placeGizmo() {
  if (state.pathPt) {
    const h = pathHandle();
    if (h && state.sel.length === 1 && state.sel[0] === state.pathPt.id) {
      proxy.position.copy(h.getWorldPosition(new THREE.Vector3()));
      proxy.quaternion.identity(); proxy.scale.set(1, 1, 1);
      gizmo.attach(proxy); gizmo.setMode("translate");
      gizmo.setTranslationSnap(Number($("#snap").value) || null);
      gizmo.showX = gizmo.showY = gizmo.showZ = true;
      return;
    }
    state.pathPt = null;
  }
  const ids = state.sel.filter((id) => view.items.has(id));
  placeFaces(ids);
  if (faceGroup.children.length) { gizmo.detach(); return; }
  if (!ids.length || state.mode === "select") { gizmo.detach(); return; }
  const box = view.boundsOf(ids);
  if (box.isEmpty()) { gizmo.detach(); return; }
  proxy.position.set((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
  proxy.quaternion.identity();
  if (ids.length === 1 && view.items.get(ids[0]).kind === "prop") proxy.quaternion.copy(view.items.get(ids[0]).obj.quaternion);
  proxy.scale.set(1, 1, 1);
  gizmo.attach(proxy);
  gizmo.setMode(state.mode);
  const snap = Number($("#snap").value) || null;
  gizmo.setTranslationSnap(snap);
  const onlyProp = ids.length === 1 && view.items.get(ids[0]).kind === "prop";
  const freeTurn = ids.every((id) => ["prop", "solid"].includes(view.items.get(id).kind) || ["spawn", "turret", "ufo", "teleporter"].includes(view.items.get(id).t.type));
  gizmo.setRotationSnap(freeTurn ? 5 * DEG : null);
  gizmo.setScaleSnap(null);
  gizmo.showX = gizmo.showZ = state.mode !== "rotate" || onlyProp;
  gizmo.showY = true;
}

// ---------------- face handles: in scale mode, drag one face of a box ----------------
const faceGroup = new THREE.Group();
scene.add(faceGroup);
let faceDrag = null;
let marquee = null; // top-view box select in progress
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const SIZE_KEY = ["w", "h", "d"], POS_KEY = ["x", "y", "z"];
/**
 * A selected thing that resizes as a box: a solid, or an object with w and d (doors, zones,
 * crates…). Its centre, its three axes (a turned solid's own) and its size along them.
 */
function boxy(id) {
  const it = view.items.get(id);
  if (!it || (it.kind !== "solid" && !(it.kind === "object" && it.t.w !== undefined && it.t.d !== undefined))) return null;
  const t = it.t, yaw = it.kind === "solid" ? (Number(t.yaw) || 0) * DEG : 0;
  if (yaw) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    return { it, yaw, axes: [new THREE.Vector3(c, 0, -sn), AXES[1], new THREE.Vector3(sn, 0, c)], size: [t.w, t.h, t.d], center: new THREE.Vector3(t.x, (t.y ?? 0) + t.h / 2, t.z) };
  }
  const b = view.boundsOf([id]);
  return b.isEmpty() ? null : { it, yaw: 0, axes: AXES, size: b.getSize(new THREE.Vector3()).toArray(), center: b.getCenter(new THREE.Vector3()) };
}
function placeFaces(ids) {
  faceGroup.clear();
  if (state.mode !== "scale" || ids.length !== 1 || state.pathPt) return;
  const bx = boxy(ids[0]); if (!bx) return;
  for (let a = 0; a < 3; a++) for (const sign of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: [0xff5a5a, 0x5aff7a, 0x5a9aff][a], depthTest: false, transparent: true, opacity: 0.9 }));
    h.renderOrder = 10;
    h.position.copy(bx.center).addScaledVector(bx.axes[a], sign * bx.size[a] / 2);
    h.rotation.y = bx.yaw;
    h.userData.face = { a, sign };
    faceGroup.add(h);
  }
  sizeFaces();
}
/** Face handles keep one size on screen. */
function sizeFaces() {
  for (const h of faceGroup.children) if (h.userData.face) h.scale.setScalar(cam.mode === "top" ? cam.topZoom * 0.025 : h.position.distanceTo(camera.position) * 0.022);
}
/** Where the pointer's ray passes closest to the line through p along axis: the distance along it. */
function alongAxis(e, p, axis) {
  ray.setFromCamera(ndc(e), camera);
  const w0 = ray.ray.origin.clone().sub(p), d = ray.ray.direction;
  const b = axis.dot(d), den = 1 - b * b;
  if (den < 1e-6) return null;
  return (axis.dot(w0) - b * d.dot(w0)) / den;
}
function faceDown(e) {
  if (!faceGroup.children.length) return false;
  ray.setFromCamera(ndc(e), camera);
  const h = ray.intersectObjects(faceGroup.children, false)[0];
  if (!h) return false;
  const { a, sign } = h.object.userData.face;
  const bx = boxy(state.sel[0]);
  const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
  ghost.renderOrder = 11;
  ghost.rotation.y = bx.yaw;
  faceGroup.add(ghost);
  faceDrag = { a, sign, id: state.sel[0], handle: h.object, start: h.object.position.clone(), axis: bx.axes[a], bx, s0: alongAxis(e, h.object.position, bx.axes[a]) ?? 0, grow: 0, ghost };
  faceMove(e);
  return true;
}
function faceMove(e) {
  const f = faceDrag;
  const s = alongAxis(e, f.start, f.axis); if (s === null) return;
  const snap = Number($("#snap").value) || 0;
  const size0 = f.bx.size[f.a];
  // Square to the world, the face lands on the snap grid; turned, it grows by snap steps.
  const face0 = f.start.dot(f.axis);
  const face = f.bx.yaw ? face0 + round(s - f.s0, snap) : round(face0 + s - f.s0, snap);
  f.grow = Math.max((face - face0) * f.sign, Math.max(snap, 0.1) - size0);
  const size = [...f.bx.size]; size[f.a] = size0 + f.grow;
  f.ghost.position.copy(f.bx.center).addScaledVector(f.axis, f.sign * f.grow / 2);
  f.ghost.scale.set(size[0], size[1], size[2]);
  f.handle.position.copy(f.start).addScaledVector(f.axis, f.sign * f.grow);
  showCoords(`${SIZE_KEY[f.a]} ${r3(size0 + f.grow)} m`);
}
async function faceUp() {
  const f = faceDrag; faceDrag = null;
  const t = view.items.get(f.id)?.t;
  if (!t || Math.abs(f.grow) < 1e-6) { placeGizmo(); return; }
  const a = f.a, size0 = f.bx.size[a];
  const fields = { [SIZE_KEY[a]]: r3((t[SIZE_KEY[a]] ?? size0) + f.grow) };
  if (a === 1) { if (f.sign < 0) fields.y = r3((t.y ?? 0) - f.grow); }
  else {
    // The far face stays put: the centre moves half the growth along the face's axis.
    for (const k of [0, 2]) { const dk = f.axis.getComponent(k) * f.sign * f.grow / 2; if (Math.abs(dk) > 1e-9) fields[POS_KEY[k]] = r3((t[POS_KEY[k]] ?? 0) + dk); }
  }
  try { await act("update", { id: f.id, fields }); } catch { await reload(); }
}

// ---------------- picking and flying ----------------
const ray = new THREE.Raycaster();
const ndc = (e) => { const r = renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
function pick(e) {
  ray.setFromCamera(ndc(e), camera);
  const hits = ray.intersectObjects(view.pickables(), false).filter((h) => h.object.visible && (h.object.material?.opacity ?? 1) > 0.01 || h.object.userData.id && !h.object.material?.transparent);
  return hits[0] ?? null;
}
function groundPoint(e) {
  ray.setFromCamera(e ? ndc(e) : new THREE.Vector2(0, 0), camera);
  const hits = ray.intersectObjects([...view.pickables(), view.ground].filter(Boolean), false);
  if (hits.length) return hits[0].point;
  const p = new THREE.Vector3();
  return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ?? cam.pos.clone().add(forward().multiplyScalar(20));
}

const keys = new Set();
let looking = false, panning = false, orbiting = false, last = null, downAt = null, orbitPivot = null;
const el = renderer.domElement;
el.addEventListener("contextmenu", (e) => e.preventDefault());
el.addEventListener("pointerdown", (e) => {
  el.setPointerCapture(e.pointerId);
  if (e.button === 0 && !e.altKey && faceDown(e)) return;
  // Top view: a left-drag that starts on empty floor draws a box and selects what is inside.
  if (cam.mode === "top" && e.button === 0 && !e.altKey && !(gizmo.object && gizmo.axis) && !pick(e)) {
    marquee = { x0: e.clientX, y0: e.clientY, add: e.shiftKey, div: Object.assign(document.createElement("div"), { className: "marquee" }) };
    wrap.appendChild(marquee.div);
  }
  last = { x: e.clientX, y: e.clientY };
  downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (e.button === 2) looking = true;
  else if (e.button === 1) panning = true;
  else if (e.button === 0 && e.altKey) { orbiting = true; const b = view.boundsOf(state.sel); orbitPivot = b.isEmpty() ? groundPoint() : b.getCenter(new THREE.Vector3()); }
});
el.addEventListener("pointermove", (e) => {
  if (faceDrag) { faceMove(e); return; }
  if (marquee) {
    const r = wrap.getBoundingClientRect();
    Object.assign(marquee.div.style, { left: `${Math.min(marquee.x0, e.clientX) - r.left}px`, top: `${Math.min(marquee.y0, e.clientY) - r.top}px`, width: `${Math.abs(e.clientX - marquee.x0)}px`, height: `${Math.abs(e.clientY - marquee.y0)}px` });
    return;
  }
  if (!last) { hover(e); return; }
  const dx = e.clientX - last.x, dy = e.clientY - last.y;
  last = { x: e.clientX, y: e.clientY };
  if (cam.mode === "top") {
    if (looking || panning) { const k = (2 * cam.topZoom) / wrap.clientHeight; cam.topCenter.x -= dx * k; cam.topCenter.z -= dy * k; applyCam(); }
    return;
  }
  if (looking) { cam.yaw -= dx * 0.004; cam.pitch = Math.max(-1.55, Math.min(1.55, cam.pitch - dy * 0.004)); applyCam(); }
  else if (panning) {
    const right = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    const k = Math.max(0.02, cam.pos.y * 0.002 + 0.03);
    cam.pos.addScaledVector(right, -dx * k).add(new THREE.Vector3(0, dy * k, 0)); applyCam();
  } else if (orbiting && orbitPivot) {
    const off = cam.pos.clone().sub(orbitPivot);
    const r = off.length();
    let yaw = Math.atan2(off.x, off.z) - dx * 0.006;
    let pitch = Math.asin(Math.max(-0.99, Math.min(0.99, off.y / r))) + dy * 0.006;
    pitch = Math.max(-0.2, Math.min(1.5, pitch));
    cam.pos.set(orbitPivot.x + r * Math.sin(yaw) * Math.cos(pitch), orbitPivot.y + r * Math.sin(pitch), orbitPivot.z + r * Math.cos(yaw) * Math.cos(pitch));
    lookAt(orbitPivot); applyCam();
  }
});
el.addEventListener("pointerup", (e) => {
  if (faceDrag) { faceUp(); return; }
  if (marquee) {
    const m = marquee; marquee = null; m.div.remove();
    if (Math.hypot(e.clientX - m.x0, e.clientY - m.y0) >= 5) {
      looking = panning = orbiting = false; last = null;
      const r = renderer.domElement.getBoundingClientRect();
      const x0 = Math.min(m.x0, e.clientX), x1 = Math.max(m.x0, e.clientX), y0 = Math.min(m.y0, e.clientY), y1 = Math.max(m.y0, e.clientY);
      const inside = [];
      for (const [id, it] of view.items) {
        if (it.t.prop) continue; // a prop's collision box goes with its prop
        const b = view.boundsOf([id]); if (b.isEmpty()) continue;
        const v = b.getCenter(new THREE.Vector3()).project(camera);
        const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height;
        if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) inside.push(id);
      }
      select(m.add ? [...state.sel, ...inside] : inside);
      return;
    }
  }
  const click = downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5 && performance.now() - downAt.t < 600;
  const wasButton0 = e.button === 0 && !orbiting;
  looking = panning = orbiting = false; last = null;
  // gizmo.axis keeps its last hover after a detach, so it only counts while attached.
  if (click && wasButton0 && !gizmo.dragging && !(gizmo.object && gizmo.axis)) onClick(e);
});
el.addEventListener("dblclick", (e) => {
  const h = pick(e);
  if (h?.object.userData.box) select([h.object.userData.box]);
});
el.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (cam.mode === "top") { cam.topZoom = Math.max(4, Math.min(600, cam.topZoom * Math.exp(e.deltaY * 0.001))); applyCam(); return; }
  cam.pos.addScaledVector(forward(), -e.deltaY * 0.05 * (e.shiftKey ? 4 : 1)); applyCam();
}, { passive: false });

function onClick(e) {
  if (state.measure) { measureClick(e); return; }
  if (state.noteMode) { const p = groundPoint(e); state.noteMode = false; $("#add-note").classList.remove("on"); newNote([r3(p.x), r3(p.y), r3(p.z)]); return; }
  const h = pick(e);
  const id = h?.object.userData.id;
  // A path handle of the selected mover picks that point for the move gizmo.
  if (id && !e.shiftKey && h.object.userData.pathPoint !== undefined && state.sel.length === 1 && state.sel[0] === id) {
    state.pathPt = { id, i: h.object.userData.pathPoint };
    placeGizmo();
    showCoords(`path point ${state.pathPt.i} of ${id} · Delete removes it`);
    return;
  }
  state.pathPt = null;
  if (!id) { if (!e.shiftKey) select([]); return; }
  if (e.shiftKey) select(state.sel.includes(id) ? state.sel.filter((x) => x !== id) : [...state.sel, id]);
  else select([id]);
}
function hover(e) {
  const h = pick(e);
  const p = h ? h.point : null;
  showCoords(h ? `${h.object.userData.id} · ${fmtV(p)}` : "");
}
function showCoords(s) { $("#coords").textContent = s; }

addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, select")) return;
  const k = e.key.toLowerCase();
  const mod = e.metaKey || e.ctrlKey;
  if (mod && k === "z") { e.preventDefault(); (e.shiftKey ? redo : undo)(); return; }
  if (mod && k === "y") { e.preventDefault(); redo(); return; }
  if (mod && k === "d") { e.preventDefault(); duplicateSel(); return; }
  if (mod && k === "a") { e.preventDefault(); select([...view.items.keys()].filter((id) => !view.items.get(id).t.prop)); return; }
  // W/A/S/D/Q/E fly (or, from the top, pan and zoom) whenever the page has the keys, not
  // only while right-dragging; Shift goes faster. The tools are on 1 to 4.
  if (!mod && !e.altKey && ["w", "a", "s", "d", "q", "e", "shift"].includes(k)) { keys.add(k); return; }
  if (looking) { keys.add(k); return; }
  if (k === "1") setMode("select"); else if (k === "2") setMode("translate"); else if (k === "3") setMode("rotate"); else if (k === "4") setMode("scale");
  else if (k === "f") frame(state.sel.length ? state.sel : null);
  else if (k === "t") setView("top"); else if (k === "p") setView("persp");
  else if (k === "l") { view.setLabels(!view.showLabels); }
  else if (k === "m") toggleMeasure();
  else if (k === "escape" && state.measure) toggleMeasure(false);
  else if (k === "escape") { if (state.pathPt) { state.pathPt = null; placeGizmo(); } else select([]); }
  else if ((k === "delete" || k === "backspace") && state.pathPt) {
    const { id, i } = state.pathPt; const t = view.items.get(id)?.t;
    state.pathPt = null;
    if (t?.path?.length > 2) act("update", { id, fields: { path: t.path.filter((_, j) => j !== i) } }); else toast("a path needs two points", true);
  }
  else if (k === "delete" || k === "backspace") { if (state.sel.length) act("remove", { ids: state.sel }).then(() => select([])); }
  else if (k.startsWith("arrow") && state.sel.length) {
    e.preventDefault();
    const s = e.shiftKey ? 0.1 : Number($("#snap").value) || 0.5;
    const fwdv = cam.mode === "top" ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    const ax = Math.abs(fwdv.x) > Math.abs(fwdv.z) ? new THREE.Vector3(Math.sign(fwdv.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(fwdv.z));
    const right = new THREE.Vector3(-ax.z, 0, ax.x);
    const d = { arrowup: ax, arrowdown: ax.clone().negate(), arrowright: right, arrowleft: right.clone().negate() }[k].multiplyScalar(s);
    if (e.altKey) d.set(0, k === "arrowup" ? s : k === "arrowdown" ? -s : 0, 0);
    act("transform", { ids: state.sel, move: [r3(d.x), r3(d.y), r3(d.z)] }, true);
  }
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

function flyStep(dt) {
  if (cam.mode === "top") {
    // From the top: W/S/A/D pan (up the screen is -z), Q/E zoom out and in.
    const d = new THREE.Vector3();
    if (keys.has("w")) d.z -= 1; if (keys.has("s")) d.z += 1;
    if (keys.has("d")) d.x += 1; if (keys.has("a")) d.x -= 1;
    const zoom = (keys.has("q") ? 1 : 0) - (keys.has("e") ? 1 : 0);
    if (!d.lengthSq() && !zoom) return;
    const fast = keys.has("shift") ? 3 : 1;
    if (d.lengthSq()) cam.topCenter.addScaledVector(d.normalize(), dt * cam.topZoom * 1.2 * fast);
    if (zoom) cam.topZoom = Math.max(4, Math.min(600, cam.topZoom * Math.exp(zoom * dt * 1.5 * fast)));
    applyCam();
    return;
  }
  const v = new THREE.Vector3();
  const f = forward(), right = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
  if (keys.has("w")) v.add(f); if (keys.has("s")) v.sub(f);
  if (keys.has("d")) v.add(right); if (keys.has("a")) v.sub(right);
  if (keys.has("e")) v.y += 1; if (keys.has("q")) v.y -= 1;
  if (v.lengthSq()) { cam.pos.addScaledVector(v.normalize(), dt * (keys.has("shift") ? 60 : 15)); applyCam(); }
}

// ---------------- views ----------------
function setView(v) {
  cam.mode = v;
  document.querySelectorAll("#views button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
  if (v === "top") { const b = view.boundsOf(state.sel.length ? state.sel : [...view.items.keys()]); if (!b.isEmpty()) { const c = b.getCenter(new THREE.Vector3()); cam.topCenter.set(c.x, 0, c.z); } }
  applyCam();
}
function frame(ids) {
  const box = view.boundsOf(ids ?? [...view.items.keys()]);
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const r = Math.max(size.x, size.z, size.y * 1.5, 4);
  if (cam.mode === "top") { cam.topCenter.set(c.x, 0, c.z); cam.topZoom = r * 0.65; }
  else {
    // Back off until the box's bounding sphere fits the view, with a margin.
    const dir = forward().normalize();
    const dist = Math.max(6, (size.length() / 2) / Math.sin((camera.fov ?? 55) * DEG / 2) * 1.15);
    cam.pos.copy(c).addScaledVector(dir, -dist).add(new THREE.Vector3(0, dist * 0.15, 0));
    lookAt(c);
  }
  applyCam();
}
function setMode(m) {
  state.mode = m;
  document.querySelectorAll("#modes button").forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
  placeGizmo();
}

// ---------------- selection ----------------
function select(ids) {
  state.selectionRevision++;
  state.sel = [...new Set(ids)];
  view.highlight(state.sel.map((id) => String(id).split(".b")[0]));
  placeGizmo();
  inspector.show(state.sel);
  renderTree();
  if (logicOn()) renderLogicPanel();
  $("#st-sel").textContent = state.sel.length ? `${state.sel.length} selected: ${state.sel.slice(0, 6).join(", ")}${state.sel.length > 6 ? "…" : ""}` : "";
}

// ---------------- level loading and live sync ----------------
async function loadLevels() {
  const j = await api.get("/api/levels");
  state.levels = j.levels;
  const pickEl = $("#level-pick");
  pickEl.innerHTML = state.levels.map((l) => `<option value="${escapeHtml(l.name)}">${escapeHtml(l.name)}${l.title ? ` · ${escapeHtml(l.title)}` : ""}</option>`).join("");
  if (state.level) pickEl.value = state.level;
}
async function openLevel(name, { keepCamera = false } = {}) {
  state.level = name;
  state.version = -1;
  $("#check-out").textContent = "Run Check to test this level.";
  $("#level-pick").value = name;
  if (!SHOT) history.replaceState(null, "", `#level=${encodeURIComponent(name)}`);
  await reload();
  if (!keepCamera) homeCamera();
  select([]);
  $("#st-level").textContent = `${name} · ${state.lv.name ?? ""}`;
  if ($("#library").classList.contains("on")) library.render();
}
function homeCamera() {
  const lv = state.lv;
  if (Array.isArray(lv.view) && lv.view.length === 5) {
    const [x, y, z, yaw, pitch] = lv.view;
    cam.pos.set(x, y, z); cam.yaw = yaw * DEG; cam.pitch = pitch * DEG;
  } else {
    const b = view.boundsOf([...view.items.keys()]);
    if (!b.isEmpty()) { const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); cam.pos.set(c.x, Math.max(s.x, s.z) * 0.6, b.max.z + Math.max(s.x, s.z) * 0.35); lookAt(c); }
  }
  applyCam();
}
async function reload() {
  const name = state.level;
  if (state.pending) { state.reloadAfter = true; return; }
  const j = await api.get(`/api/level/${encodeURIComponent(name)}`);
  if (state.pending) { state.reloadAfter = true; return; }
  if (name !== state.level || j.version < state.version || j.version < (state.wrote[name] ?? 0)) return;
  if (state.version >= 0 && j.version !== state.version) {
    $("#check-out").textContent = "Level changed. Run Check again.";
  }
  state.lv = j.json; state.version = j.version; state.canUndo = j.can_undo; state.canRedo = j.can_redo; state.notes = j.notes ?? [];
  const before = new Set(view.items.keys());
  const rebuilt = view.sync(state.lv, { selected: new Set(state.sel), onAsync: () => {} });
  state.sel = state.sel.filter((id) => findThing(id));
  view.highlight(state.sel.map((id) => String(id).split(".b")[0]));
  placeGizmo();
  if (!dragStart) inspector.show(state.sel, { keepFocus: true });
  renderTree();
  renderNotes();
  if (logicOn()) renderLogicPanel();
  $("#undo").disabled = !state.canUndo; $("#redo").disabled = !state.canRedo;
  return { rebuilt, added: [...view.items.keys()].filter((id) => !before.has(id)) };
}
function findThing(id) {
  const lv = state.lv;
  for (const s of lv.solids ?? []) if (s.id === id) return { kind: "solid", t: s };
  for (const o of lv.objects ?? []) { if (o.id === id) return { kind: "object", t: o }; for (const b of o.boxes ?? []) if (b.id === id) return { kind: "box", t: b, parent: o }; }
  for (const p of lv.props ?? []) if (p.id === id) return { kind: "prop", t: p };
  return null;
}
state.find = findThing;

let reloadQueued = false;
function liveSync() {
  if (SHOT) return;
  listen(async (event, c) => {
    if (event === "hello") { $("#st-sync").textContent = "live"; $("#st-sync").className = "live"; return; }
    if (event === "down") { $("#st-sync").textContent = "reconnecting…"; $("#st-sync").className = ""; return; }
    if (event === "check") { if (c.level === state.level && c.result.version === state.version) showCheck(c.result); return; }
    if (event === "job") { $("#st-sync").textContent = c; return; }
    if (event !== "change") return;
    if (!c.level) { if (/^(made sound|added asset)/.test(c.summary)) { loadSounds().then(() => inspector.show(state.sel, { keepFocus: true })); if ($("#library").classList.contains("on")) library.refresh(); } return; }
    if (!state.levels.some((l) => l.name === c.level) || /^(created|deleted)/.test(c.summary)) await loadLevels();
    if (c.level !== state.level) return;
    if (reloadQueued) return;
    reloadQueued = true;
    setTimeout(async () => {
      reloadQueued = false;
      const r = await reload().catch(() => null);
      if (!state.myVersions.has(c.version) && c.author !== AUTHOR) {
        toast(`${c.author}: ${c.summary}`);
        flash([...(c.ids ?? []), ...(r?.added ?? [])]);
      }
    }, 30);
  });
}
function flash(ids) {
  const objs = ids.map((id) => view.items.get(String(id).split(".b")[0])?.obj).filter(Boolean);
  if (!objs.length) return;
  const box = new THREE.Box3(); objs.forEach((o) => box.expandByObject(o, true));
  const helper = new THREE.Box3Helper(box.expandByScalar(0.3), 0xffd040);
  scene.add(helper);
  setTimeout(() => scene.remove(helper), 1600);
}

// ---------------- outliner and palette ----------------
const TYPE_ORDER = ["solid", "prop", "spawn", "mover", "door", "structure", "crate", "zone", "area", "teleporter", "goody", "turret", "ufo", "switch", "counter", "and", "timer", "text", "flag", "goal", "bomb", "site"];
function thingName(kind, t) {
  const type = kind === "object" ? t.type : kind;
  const bits = [t.name, t.item, t.mesh && kind === "prop" ? t.mesh : null, t.team ? `team ${t.team}` : null, t.text ? `“${String(t.text).slice(0, 24)}”` : null, t.output ? `→ ${t.output}` : null, t.prop ? `collision of ${t.prop}` : null].filter(Boolean);
  return { type, label: bits.join(" · ") || (t.x !== undefined ? `(${(+t.x).toFixed(1)}, ${(+t.z).toFixed(1)})` : "") };
}
function renderTree() {
  if (SHOT || !state.lv) return;
  const s = $("#search").value.trim().toLowerCase();
  const groups = new Map();
  const add = (kind, t) => {
    const { type, label } = thingName(kind, t);
    if (s && !(`${t.id} ${type} ${label} ${JSON.stringify(t)}`.toLowerCase().includes(s))) return;
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push({ t, label });
  };
  (state.lv.solids ?? []).forEach((t) => add("solid", t));
  (state.lv.objects ?? []).forEach((t) => add("object", t));
  (state.lv.props ?? []).forEach((t) => add("prop", t));
  const open = new Set([...document.querySelectorAll("#tree details[open]")].map((d) => d.dataset.type));
  const sel = new Set(state.sel);
  const html = [...groups].sort((a, b) => TYPE_ORDER.indexOf(a[0]) - TYPE_ORDER.indexOf(b[0])).map(([type, list]) => {
    const isOpen = open.has(type) || s || list.some((x) => sel.has(x.t.id)) || (list.length < 12 && type !== "solid");
    return `<details data-type="${escapeHtml(type)}"${isOpen ? " open" : ""}><summary><b>${escapeHtml(type)}</b> ${list.length}</summary>${list.map(({ t, label }) =>
      `<div class="item${sel.has(t.id) ? " sel" : ""}" data-id="${escapeHtml(t.id)}">${t.color ? `<span class="sw" style="background:${safeColor(t.color)}"></span>` : ""}<span class="id">${escapeHtml(t.id)}</span>${escapeHtml(label)}</div>`).join("")}</details>`;
  }).join("");
  $("#tree").innerHTML = html || `<p class="dim">Nothing yet. Use Add.</p>`;
}
$("#tree").addEventListener("click", (e) => {
  const it = e.target.closest(".item");
  if (!it) return;
  const id = it.dataset.id;
  if (e.shiftKey || e.metaKey) select(state.sel.includes(id) ? state.sel.filter((x) => x !== id) : [...state.sel, id]); else select([id]);
});
$("#tree").addEventListener("dblclick", (e) => { const it = e.target.closest(".item"); if (it) frame([it.dataset.id]); });
$("#search").addEventListener("input", renderTree);

const DEFAULTS = {
  solid: { w: 4, d: 4, h: 2, color: "#8a8f99" }, prop: { mesh: "cylinder", scale: 2, color: "#a0a8b0" },
  spawn: {}, mover: { boxes: [{ x: 0, z: 0, y: 0, w: 4, d: 4, h: 0.4, color: "#6fb3a0" }] }, zone: { r: 3, damage: 10 },
  crate: { w: 2, d: 2, h: 2 }, turret: {}, ufo: { y: 6 }, goody: { item: "shields", respawn: 30 }, door: { w: 4, d: 1, h: 3, dy: -3, toggle: "door" },
  structure: { w: 2, d: 2, h: 3 }, area: { r: 3, enter: "area" }, teleporter: { group: "tp" }, flag: {}, goal: { team: 1, r: 3 }, bomb: {}, site: { w: 8, d: 8 },
  switch: { input: "switch-hit", sendOn: "on", sendOff: "off" }, counter: { input: "count", n: 3, output: "counted" }, and: { inputs: ["a", "b"], output: "both" },
  timer: { input: "go", wait: 3, output: "later" }, text: { input: "start", text: "Hello", once: true },
};
const LOGIC_TYPES = ["switch", "counter", "and", "timer", "text"];
function renderPalette() {
  const objs = Object.keys(state.schema.objects).filter((t) => !LOGIC_TYPES.includes(t));
  $("#pal-basic").innerHTML = ["solid", "prop"].map((t) => `<button data-add="${t}">${t}</button>`).join("") + ["box", "cylinder", "cone", "sphere", "wedge", "arch", "pipe", "torus", "pyramid", "capsule", "ring", "plane"].map((m) => `<button data-add="prop" data-mesh="${m}" title="prop: ${m}">${m}</button>`).join("");
  $("#pal-objects").innerHTML = objs.map((t) => `<button data-add="${escapeHtml(t)}" title="${escapeHtml(state.schema.objects[t].doc)}">${escapeHtml(t)}</button>`).join("");
  $("#pal-logic").innerHTML = LOGIC_TYPES.map((t) => `<button data-add="${t}" title="${escapeHtml(state.schema.objects[t].doc)}">${t}</button>`).join("");
  $("#pal-patterns").innerHTML = Object.entries(state.patterns).map(([k, p]) => `<button data-pattern="${escapeHtml(k)}" title="${escapeHtml(p.doc)}">${escapeHtml(k.replace(/_/g, " "))}</button>`).join("");
}
$("#add").addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b || !state.level) return;
  const p = groundPoint();
  const snap = Number($("#snap").value) || 0.5;
  const x = r3(round(p.x, snap)), z = r3(round(p.z, snap)), y = r3(Math.max(0, round(p.y, 0.1)));
  if (b.dataset.add) {
    const type = b.dataset.add;
    const fields = structuredClone(DEFAULTS[type] ?? {});
    if (b.dataset.mesh) fields.mesh = b.dataset.mesh;
    if (!LOGIC_TYPES.includes(type)) Object.assign(fields, { x, z }, y > 0.05 ? { y } : {});
    if (type === "mover") fields.path = [[x, y, z], [x, y + 4, z]], fields.time = 3, fields.mode = "pingpong", fields.wait = 2, fields.name = `mover${Date.now() % 1000}`;
    const r = await act("add", { type, fields });
    select(r.ids.slice(0, 1));
    if (!LOGIC_TYPES.includes(type)) setMode(state.mode === "select" ? "translate" : state.mode);
  } else if (b.dataset.pattern) {
    const params = patternDefaults(b.dataset.pattern, x, z, y);
    const r = await act("add_pattern", { pattern: b.dataset.pattern, params });
    select(r.ids);
    toast(r.summary);
  }
});
function patternDefaults(k, x, z, y) {
  return {
    lift: { x, z, y0: y, y1: y + 4 }, ship: { path: [[x, y + 2, z], [x + 30, y + 2, z]] }, crusher: { x, z }, switch_door: { switch: { x, z, y: 1.5 }, door: { x: x + 4, z, w: 1, d: 4, h: 3 } },
    shootable_gate: { target: { x, z }, door: { x: x + 4, z, w: 1, d: 4, h: 3 } }, timed_door: { area: { x, z }, door: { x: x + 4, z, w: 1, d: 4, h: 3 } },
    waves: { at: [x, z], waves: [2, 3] }, teleporter_pair: { a: [x, z], b: [x + 20, z] }, goal_pad: { x, z, requires: [] }, marker_hunt: { points: [[x, z], [x + 8, z], [x, z + 8]] },
    spawn_ring: { at: [x, z], r: 15, count: 8 }, pickup_island: { x, z },
  }[k] ?? {};
}

// ---------------- measuring ----------------
// Click two points: distance, rise and line of sight between eyes 2.05 m above them (the
// measure tool), drawn as a line, green when clear and red when something is in the way.
const measureGroup = new THREE.Group();
scene.add(measureGroup);
// A medium HECTOR's standing eye over its feet, as the game has it (schema.js HULL_EYE).
const EYE = 2.05;
function toggleMeasure(on = !state.measure) {
  state.measure = on ? { a: null } : null;
  $("#measure").classList.toggle("on", !!on);
  if (on) { clearMeasure(); showMeasure(`<b>Measure</b>: click the first point. <span class="dim">Esc or M stops.</span>`); }
  else { clearMeasure(); $("#measure-out").hidden = true; }
}
function clearMeasure() { for (const c of [...measureGroup.children]) { measureGroup.remove(c); c.geometry?.dispose(); } }
function showMeasure(html) { const o = $("#measure-out"); o.innerHTML = html; o.hidden = false; }
function marker(p, color) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false }));
  m.position.copy(p); m.renderOrder = 20; measureGroup.add(m);
  const stem = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p, p.clone().add(new THREE.Vector3(0, EYE, 0))]), new THREE.LineBasicMaterial({ color, depthTest: false }));
  stem.renderOrder = 20; measureGroup.add(stem);
}
async function measureClick(e) {
  const p = groundPoint(e).clone();
  const m = state.measure;
  if (!m.a || m.b) { clearMeasure(); m.a = p; m.b = null; marker(p, 0xffd040); showMeasure(`<b>Measure</b>: from ${fmtV(p)}. Click the second point.`); return; }
  m.b = p; marker(p, 0xffd040);
  try {
    const r = await api.tool("measure", { level: state.level, from: [r3(m.a.x), r3(m.a.y + EYE), r3(m.a.z)], to: [r3(p.x), r3(p.y + EYE), r3(p.z)] });
    const a = m.a.clone().add(new THREE.Vector3(0, EYE, 0)), b = p.clone().add(new THREE.Vector3(0, EYE, 0));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: r.line_of_sight ? 0x7ee2a8 : 0xff6b6b, depthTest: false }));
    line.renderOrder = 20; measureGroup.add(line);
    const blocked = r.blocked_by.map((x) => `<a href="#" data-sel="${escapeHtml(x.id)}">${escapeHtml(x.id)}</a>`).join(", ");
    showMeasure(`<b>${Number(r.distance)} m</b> (${Number(r.ground_distance)} m across, rise ${r.rise >= 0 ? "+" : ""}${Number(r.rise)} m) · ${r.line_of_sight ? `<span class="ok">can see</span>` : `<span class="err">blocked by ${blocked}</span>`}<br><span class="dim">eyes ${EYE} m above each point · click again to start over · Esc stops</span>`);
  } catch (err) { showMeasure(`<span class="err">${escapeHtml(err.message)}</span>`); }
}

// ---------------- stairs and ramps ----------------
$("#builders").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-build]");
  if (!b || !state.level) return;
  const p = here();
  const n = (id) => Number($(`#${id}`).value);
  const common = { x: p.x, z: p.z, ...(p.y > 0.05 ? { y: p.y } : {}), toward: $("#b-toward").value, width: n("b-width") };
  const r = b.dataset.build === "stairs"
    ? await act("make_stairs", { ...common, count: Math.round(n("b-count")), rise: n("b-rise"), run: n("b-run") }).catch(() => null)
    : await act("make_ramp", { ...common, length: n("b-length"), height: n("b-height"), step: n("b-step") }).catch(() => null);
  if (r?.ids) { select(r.ids); toast(r.summary ?? `${r.ids.length} steps`); }
});
/** Where new things go: the ground in the middle of the view, snapped. */
function here() {
  const p = groundPoint();
  const snap = Number($("#snap").value) || 0.5;
  return { x: r3(round(p.x, snap)), z: r3(round(p.z, snap)), y: r3(Math.max(0, round(p.y, 0.1))) };
}

// ---------------- commands ----------------
async function undo() { await act("undo", {}, true); }
async function redo() { await act("redo", {}, true); }
async function duplicateSel() { if (!state.sel.length) return; const s = Number($("#snap").value) || 1; const r = await act("duplicate", { ids: state.sel, offset: [Math.max(2, s * 4), 0, 0] }); select(r.ids); }
$("#undo").onclick = undo; $("#redo").onclick = redo;
$("#modes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setMode(b.dataset.mode); });
$("#views").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setView(b.dataset.view); });
$("#frame").onclick = () => frame(state.sel.length ? state.sel : null);
$("#measure").onclick = () => toggleMeasure();
$("#measure-out").addEventListener("click", (e) => { const a = e.target.closest("[data-sel]"); if (a) { e.preventDefault(); select([a.dataset.sel]); frame([a.dataset.sel]); } });
$("#snap").addEventListener("change", placeGizmo);
$("#level-pick").addEventListener("change", (e) => openLevel(e.target.value));
$("#play").onclick = () => window.open(gameUrl(state.level, "play&god"), "_blank");
$("#look").onclick = () => {
  const yaw = cam.yaw / DEG, pitch = cam.pitch / DEG;
  window.open(gameUrl(state.level, `bots=0&still=0.5&cam=${[cam.pos.x, cam.pos.y, cam.pos.z, yaw, pitch].map((v) => v.toFixed(2)).join(",")}`), "_blank");
};
$("#new-level").onclick = async () => {
  const name = prompt("New level file name (letters, digits, - and _):");
  if (!name) return;
  try { await api.tool("create_level", { level: name, template: "arena" }); await loadLevels(); openLevel(name); } catch (e) { toast(e.message, true); }
};
document.querySelectorAll(".tabs").forEach((tabs) => tabs.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (!b) return;
  const panel = tabs.parentElement;
  tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  panel.querySelectorAll(":scope > .tab").forEach((t) => t.classList.toggle("on", t.id === b.dataset.tab));
  if (b.dataset.tab === "logic") renderLogicPanel();
  if (b.dataset.tab === "library") library.refresh();
}));

// ---------------- checks ----------------
$("#check").onclick = async () => {
  $("#check").disabled = true; $("#check").textContent = "Checking…";
  document.querySelector('#right .tabs [data-tab="checks"]').click();
  $("#check-out").innerHTML = `<p class="dim">Running the harness…</p>`;
  const level = state.level;
  try {
    const r = await act("check_level", {}, true);
    if (state.level === level && r.version === state.version) showCheck(r);
  } catch (e) {
    if (state.level === level) $("#check-out").textContent = e.message;
  } finally {
    $("#check").disabled = false;
    $("#check").textContent = "Check";
  }
};
function showCheck(r) {
  const row = (lvl, m) => `<div class="chk ${lvl}" data-ids="${escapeHtml((m.ids ?? []).join(","))}">${escapeHtml(m.msg ?? m)}</div>`;
  $("#check-out").innerHTML = `<h3>${r.ok ? "Loads and plays" : "Problems"}: ${Number(r.errors?.length) || 0} errors, ${Number(r.warnings?.length) || 0} warnings</h3>` +
    r.errors.map((m) => row("error", m)).join("") + r.warnings.map((m) => row("warning", m)).join("") + `<h4>Playtest</h4>` + (r.notes ?? []).map((m) => row("note", { msg: m })).join("");
}
$("#check-out").addEventListener("click", (e) => { const c = e.target.closest(".chk"); if (c?.dataset.ids) { const ids = c.dataset.ids.split(",").filter(Boolean); select(ids); frame(ids); } });

// ---------------- logic ----------------
const logicOn = () => $("#logic").classList.contains("on");
async function renderLogicPanel() {
  if (!state.level) return;
  const g = await api.tool("signal_graph", { level: state.level }).catch(() => null);
  if (g) renderLogic($("#logic"), state.lv, g, state.sel, (ids) => { select(ids); if (ids.length) frame(ids); });
}

// ---------------- notes ----------------
const notePins = new THREE.Group();
scene.add(notePins);
function renderNotes() {
  if (SHOT) return;
  const all = $("#show-resolved").checked;
  const list = state.notes.filter((n) => all || !n.resolved);
  $("#note-count").textContent = state.notes.filter((n) => !n.resolved).length || "";
  $("#note-list").innerHTML = list.map((n) => `<div class="note${n.resolved ? " resolved" : ""}" data-id="${escapeHtml(n.id)}">
    <div class="meta">${escapeHtml(n.id)} · ${escapeHtml(n.author)} · ${escapeHtml(new Date(n.time).toLocaleString())}${Array.isArray(n.ids) && n.ids.length ? ` · on ${escapeHtml(n.ids.join(", "))}` : ""}${n.resolved ? ` · resolved by ${escapeHtml(n.resolved_by ?? "")}` : ""}</div>
    <div>${escapeHtml(n.text)}</div>
    ${(n.replies ?? []).map((r) => `<div class="reply"><span class="dim">${escapeHtml(r.author)}:</span> ${escapeHtml(r.text)}</div>`).join("")}
    <div class="row" style="margin-top:4px"><button data-act="go">Show</button><button data-act="reply">Reply</button><button data-act="${n.resolved ? "reopen" : "resolve"}">${n.resolved ? "Reopen" : "Resolve"}</button></div></div>`).join("") || `<p class="dim">No notes. Pin one to tell an agent what to change.</p>`;
  for (const c of [...notePins.children]) { notePins.remove(c); c.element?.remove(); }
  for (const n of list) {
    let pos = n.at ? new THREE.Vector3(...n.at) : null;
    if (!pos && n.ids?.length) { const b = view.boundsOf(n.ids); if (!b.isEmpty()) pos = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2); }
    if (!pos) continue;
    const d = document.createElement("div");
    d.className = `pin${n.resolved ? " resolved" : ""}`;
    d.appendChild(document.createElement("span")).textContent = String(n.id ?? "").slice(1);
    d.title = n.text;
    d.onclick = () => { document.querySelector('#right .tabs [data-tab="notes"]').click(); document.querySelector(`.note[data-id="${CSS.escape(String(n.id ?? ""))}"]`)?.scrollIntoView(); if (n.ids?.length) select(n.ids); };
    const o = new CSS2DObject(d);
    o.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
    notePins.add(o);
  }
}
$("#show-resolved").onchange = renderNotes;
$("#add-note").onclick = () => {
  if (state.sel.length) { newNote(null); return; }
  state.noteMode = !state.noteMode;
  $("#add-note").classList.toggle("on", state.noteMode);
  toast(state.noteMode ? "Click where the note goes (or select things first to pin it on them)" : "Cancelled");
};
async function newNote(at) {
  const text = prompt(state.sel.length && !at ? `Note on ${state.sel.join(", ")}:` : "Note:");
  if (!text) return;
  await act("add_note", { text, ids: at ? [] : state.sel, at: at ?? undefined, author: AUTHOR });
  document.querySelector('#right .tabs [data-tab="notes"]').click();
}
$("#note-list").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const id = b.closest(".note").dataset.id;
  const n = state.notes.find((x) => x.id === id);
  if (b.dataset.act === "go") { if (n.ids?.length) { select(n.ids); frame(n.ids); } else if (n.at) { cam.mode === "top" ? (cam.topCenter.set(n.at[0], 0, n.at[2]), applyCam()) : (lookAt(new THREE.Vector3(...n.at), new THREE.Vector3(n.at[0] + 12, n.at[1] + 10, n.at[2] + 12)), applyCam()); } }
  if (b.dataset.act === "reply") { const t = prompt("Reply:"); if (t) await act("add_note", { text: t, reply_to: id, author: AUTHOR }); }
  if (b.dataset.act === "resolve") await act("resolve_note", { id, author: AUTHOR });
  if (b.dataset.act === "reopen") await act("resolve_note", { id, reopen: true, author: AUTHOR });
});

// ---------------- inspector ----------------
const inspector = new Inspector($("#inspect"), {
  state,
  update: (id, fields) => act("update", { id, fields }),
  updateMany: (ids, fields) => act("batch", { edits: ids.map((id) => ({ op: "update", id, fields })) }),
  setLevel: (fields) => act("set_level", { fields }),
  act: (name, args) => act(name, args),
  tool: (name, args) => api.tool(name, args),
  remove: (ids) => act("remove", { ids }).then(() => select([])),
  duplicate: duplicateSel,
  transform: (args) => act("transform", { ids: state.sel, ...args }),
  mirror: (args) => act("mirror", { ids: state.sel, ...args }).then((r) => select(r.ids)),
  select, frame,
  get: api.get,
  signals: () => { const s = new Set(); const walk = (v) => { if (typeof v === "string") s.add(v); }; for (const o of state.lv.objects ?? []) for (const [k, v] of Object.entries(o)) if (["start", "stop", "toggle", "open", "close", "fire", "input", "enter", "exit", "kill", "hit", "output", "signal", "sendOn", "sendOff", "setOn", "setOff", "done", "recall"].includes(k)) walk(v); else if (k === "inputs") (v ?? []).forEach(walk); return [...s].sort(); },
});

const library = new Library($("#library"), {
  state, get: api.get, tool: (name, args) => api.tool(name, args), act: (name, args) => act(name, args),
  select, toast, here, loadLevels, openLevel, dropTarget: $("#view"),
});

// ---------------- the loop ----------------
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  tick(dt);
  flyStep(dt);
  view.gridFor(camera, cam.mode === "top" ? cam.topZoom : null);
  view.animate(dt);
  sizeFaces();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// ---------------- pictures for agents (?shot) ----------------
async function shot() {
  document.body.classList.add("shot");
  window.__avnShot = { ready: false };
  try {
    state.level = q.get("level");
    const j = await api.get(`/api/level/${encodeURIComponent(state.level)}`);
    state.lv = j.json;
    resize();
    view.sync(state.lv, { selected: new Set((q.get("ids") ?? "").split(",").filter(Boolean)) });
    const ids = (q.get("ids") ?? "").split(",").filter(Boolean);
    if (ids.length) view.highlight(ids);
    view.setLabels(q.get("labels") === "1", (it) => it.kind !== "solid" && !(it.kind === "object" && it.t.type === "zone" && !it.t.name));
    const v = q.get("view") ?? "top";
    const all = view.boundsOf([...view.items.keys()]);
    const box = ids.length ? view.boundsOf(ids) : all;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.z, 8);
    if (v === "top") {
      cam.mode = "top"; cam.topCenter.set(c.x, 0, c.z);
      const a = wrap.clientWidth / wrap.clientHeight;
      cam.topZoom = Math.max(size.z / 2, size.x / 2 / a) * 1.08 + 2;
    } else if (v === "camera" && q.get("from") && q.get("at")) {
      cam.mode = "persp"; lookAt(new THREE.Vector3(...q.get("at").split(",").map(Number)), new THREE.Vector3(...q.get("from").split(",").map(Number)));
    } else {
      cam.mode = "persp";
      const dist = r * (v === "frame" ? 1.0 : 0.85);
      lookAt(c, new THREE.Vector3(c.x + dist * 0.7, c.y + dist * 0.75, c.z + dist * 0.7));
    }
    applyCam();
    view.gridFor(camera, cam.mode === "top" ? cam.topZoom : null);
    if (v === "top") addScaleBar(cam.topZoom);
    // Let async meshes and textures arrive, then draw two frames.
    await new Promise((res) => setTimeout(res, 400));
    renderer.render(scene, camera); labelRenderer.render(scene, camera);
    await new Promise((res) => requestAnimationFrame(() => { renderer.render(scene, camera); labelRenderer.render(scene, camera); res(); }));
    window.__avnShot = { ready: true, info: { level: state.level, view: v, camera: cam.mode === "top" ? { top: true, center: [r3(cam.topCenter.x), r3(cam.topCenter.z)], half_height_m: r3(cam.topZoom), north: "up is -z" } : { from: cam.pos.toArray().map(r3), yaw: r3(cam.yaw / DEG), pitch: r3(cam.pitch / DEG) }, bounds: { min: all.min.toArray().map(r3), max: all.max.toArray().map(r3) }, things: view.items.size } };
  } catch (e) {
    window.__avnShot = { error: String(e.message ?? e) };
  }
}
function addScaleBar(halfH) {
  const d = document.createElement("div");
  const pxPerM = wrap.clientHeight / (2 * halfH);
  const nice = [1, 2, 5, 10, 20, 50, 100].find((m) => m * pxPerM > 80) ?? 100;
  d.style.cssText = `position:absolute;left:12px;bottom:12px;color:#fff;font:12px sans-serif;text-shadow:0 1px 2px #000;z-index:5`;
  d.innerHTML = `<div style="width:${nice * pxPerM}px;height:6px;border:2px solid #fff;border-top:0"></div>${nice} m · grid 1 m / 10 m · up = −z (heading 180) · +x right`;
  $("#view").appendChild(d);
}

// HTML escaping (esc.js): every level value that reaches the page's HTML goes through it.
const escapeHtml = esc;
export { escapeHtml };

/** The sounds a level can name, for the inspector's ▶ buttons. */
async function loadSounds() {
  try {
    const [r, a] = await Promise.all([api.tool("list_sounds", {}), api.tool("list_assets", {})]);
    window.__avnSounds = r.game; window.__avnSoundFiles = r.files;
    setTextures(a.textures);
  } catch {}
}

// ---------------- start ----------------
(async () => {
  resize();
  requestAnimationFrame(loop);
  if (SHOT) { await shot(); return; }
  if (HOSTED) { $("#new-level").style.display = "none"; document.title = "Avara Next level editor (private link)"; }
  const s = await api.get("/api/schema");
  state.schema = s.schema; state.patterns = s.patterns;
  inspector.setSchema(s.schema);
  await loadSounds();
  renderPalette();
  await loadLevels();
  const want = new URLSearchParams(location.hash.slice(1)).get("level") ?? q.get("level");
  const first = state.levels.find((l) => l.name === want && !l.broken) ?? state.levels.find((l) => !l.broken);
  if (first) await openLevel(first.name);
  liveSync();
  window.__avnReady = true;
})().catch((e) => { toast(String(e.message ?? e), true, 20000); console.error(e); });
