// Hector visor. All instruments are geometry in the overlay's HDR pass
// (overlay.js): MSAA, then bloom, tone mapping and the game's colour grade.
// Units are pixels at 1280x720, down from the top of the inside of the glass.
import * as THREE from "three/webgpu";
import { attribute, dot, float, max, mix, normalFlat, uniform, vec3 } from "three/tsl";
import { WALKER_MODELS } from "./walker/models.js";

const RANGE = 30; // metres, horizontal. Circles at 10 and 20 m.
const CAPACITY = [[3, 6, 3], [4, 8, 4], [8, 12, 5]]; // missiles, grenades, boosts
const clamp = n => Math.max(0, Math.min(1, n));
const TAU = Math.PI * 2;
// Linear colours. Only the bright edges and active instruments reach bloom.
const GLASS = [0.004, 0.023, 0.065], DIM = [0.06, 0.22, 0.36];
const BLUE = [0.1, 0.66, 1.28], ICE = [0.28, 1.08, 1.48], WHITE = [1.16, 1.45, 1.6];
const RED = [1.9, 0.13, 0.045], AMBER = [1.55, 0.68, 0.09], GREEN = [0.14, 1.55, 0.74];

// Batch the transparent instruments in paint order. No canvas, texture
// uploads, per-contact objects or extra passes. Reuse the buffers every frame.
function glassBatch(parent) {
  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(8192 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const ink = new THREE.BufferAttribute(new Float32Array(8192 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", pos);
  geometry.setAttribute("aInk", ink);
  const m = new THREE.MeshBasicNodeMaterial({
    depthTest: false, depthWrite: false, transparent: true, fog: false, side: THREE.DoubleSide,
  });
  m.forceSinglePass = true;
  const color = attribute("aInk", "vec4");
  m.colorNode = color.rgb;
  m.opacityNode = color.a;
  const mesh = new THREE.Mesh(geometry, m);
  mesh.frustumCulled = false;
  mesh.name = "visor-glass";
  mesh.renderOrder = 5;
  parent.add(mesh);
  let count = 0;
  function point(x, y, c, a) {
    pos.setXYZ(count, x, -y, 0);
    ink.setXYZW(count++, c[0], c[1], c[2], a);
  }
  function tri(ax, ay, bx, by, cx, cy, c, a = 1) {
    if (count + 3 > pos.count) return;
    point(ax, ay, c, a); point(bx, by, c, a); point(cx, cy, c, a);
  }
  function quad(ax, ay, bx, by, cx, cy, dx, dy, c, a = 1) {
    tri(ax, ay, bx, by, cx, cy, c, a);
    tri(cx, cy, dx, dy, ax, ay, c, a);
  }
  function line(x, y, u, v, width, c, a = 1) {
    const s = width * 0.5 / (Math.hypot(u - x, v - y) || 1);
    const dx = (v - y) * s, dy = (x - u) * s;
    quad(x + dx, y + dy, u + dx, v + dy, u - dx, v - dy, x - dx, y - dy, c, a);
  }
  function finish() {
    geometry.setDrawRange(0, count);
    for (const b of [pos, ink]) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, count * b.itemSize);
      b.needsUpdate = true;
    }
    count = 0;
  }
  return { tri, quad, line, finish };
}

// Actual DXF meshes, looking slightly down across the four missile wings.
function icon(parent, name, width) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(WALKER_MODELS[name].tris, 3));
  g.center();
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false, transparent: true });
  const tint = uniform(new THREE.Color()), bright = uniform(1);
  const light = max(dot(normalFlat, vec3(-0.35, 0.7, 0.6).normalize()), 0);
  m.colorNode = tint.mul(mix(float(0.32), float(1.4), light)).mul(bright);
  const obj = new THREE.Mesh(g, m);
  obj.name = "visor-" + name;
  obj.frustumCulled = false;
  obj.renderOrder = 6;
  obj.rotation.set(...(name === "missile" ? [0.21, 1.94, 0] : [1.15, 0, -0.3]));
  obj.scale.setScalar(width / new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).x);
  // Counter the off-axis perspective at the corner. Keep the actual depth
  // for occlusion and facet lighting, even at wide fields of view.
  obj.updateMatrix();
  const model = obj.matrix.clone();
  obj.matrixAutoUpdate = false;
  parent.add(obj);
  return (x, y, color, power) => {
    const d = -parent.position.z;
    const sx = (parent.position.x + x * parent.scale.x) / d;
    const sy = (parent.position.y - y * parent.scale.y) / d;
    obj.matrix.makeShear(0, 0, 0, 0, -sx, -sy).multiply(model).setPosition(x, -y, 0);
    obj.matrixWorldNeedsUpdate = true;
    tint.value.fromArray(color);
    bright.value = power;
  };
}

const DIGITS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
const SEGMENTS = [[0,0,10,0], [10,0,10,9], [10,9,10,18], [0,18,10,18], [0,9,0,18], [0,0,0,9], [0,9,10,9]];

export function buildVisor({ overlay }) {
  const root = new THREE.Group();
  root.name = "visor";
  root.visible = false;
  overlay.scene.add(root);
  const { tri, quad, line, finish } = glassBatch(root);
  const missile = icon(root, "missile", 50), grenade = icon(root, "grenade", 27);
  let clock = 0, last = null, trail = 0, hold = 0, flash = 0;

  function number(n, right, top, scale, color) {
    for (const ch of String(n).split("").reverse()) {
      const bits = DIGITS[ch];
      for (let i = 0; i < 7; i++) {
        if (!(bits & (1 << i))) continue;
        const [x, y, u, v] = SEGMENTS[i];
        line(right + (x - 10 - y * .12) * scale, top + y * scale,
          right + (u - 10 - v * .12) * scale, top + v * scale, 3 * scale, color);
      }
      right -= 16 * scale;
    }
  }

  // The two halves drain toward the centre. Trail shows only recently lost shield.
  function shields(f, color, strength) {
    for (const sign of [-1, 1]) {
      const x = n => sign * n;
      quad(x(19), 2, x(213), 5, x(194), 29, x(26), 27, GLASS, .82);
      line(x(20), 2, x(213), 5, 1, ICE, .7);
      line(x(26), 28, x(194), 30, 1.4, color, .95);
      line(x(194), 30, x(213), 5, 1.4, color, .92);
      line(x(207), 21, x(219), 5, 3, color, .7);
      line(x(39), 32, x(158), 34, 1, ICE, .45);
      const cells = (value, tint, opacity) => {
        for (let i = 0; i < 10; i++) {
          const part = clamp(value * 10 - i);
          if (!part) break;
          const j = i + part * .91;
          const top = k => x(24 + k * 18.1), base = k => x(29 + k * 16.4);
          quad(top(i), 6 + i * .2, top(j), 6 + j * .2, base(j), 23 + j * .25, base(i), 23 + i * .25, tint, opacity);
        }
      };
      cells(1, DIM, .58);
      if (trail > f) cells(trail, WHITE, .34);
      cells(f, color, strength);
      quad(0, 0, x(20), 2, x(16), 30, 0, 39, GLASS, .88);
      line(x(16), 30, 0, 39, 2, color);
      line(0, 7, x(10), 10, 2, color);
      line(x(10), 9, x(8), 22, 2, color);
      line(x(8), 21, 0, 28, 2, color);
    }
    quad(0, 10, 7, 12, 5, 20, 0, 25, color, .72);
  }

  function power(x, f, boosters, capacity, boost, strength) {
    const c = boost ? GREEN : f <= .25 ? RED : ICE;
    quad(x, 5, x + 211, 2, x + 202, 31, x + 8, 34, GLASS, .84);
    line(x, 5, x + 211, 2, 1, BLUE, .8);
    line(x + 8, 34, x + 202, 31, 1.4, c, .85);
    // One lightning bolt for the battery. Separate paired fins count boost charges.
    quad(x + 18, 9, x + 25, 9, x + 17, 20, x + 10, 20, c);
    tri(x + 16, 18, x + 24, 18, x + 12, 30, c);
    for (let i = 0; i < 8; i++) {
      const u = x + 31 + i * 21, y = 11 - .3 * i;
      const cell = (w, col, a) => quad(u, y, u + w, y, u + w - 5, y + 16, u - 5, y + 16, col, a);
      cell(19, DIM, .66);
      cell(19 * clamp(f * 8 - i), c, strength);
    }
    const end = x + 23 + capacity * 23;
    quad(x + 9, 36, end, 36, end - 6, 57, x + 16, 57, GLASS, .68);
    for (let i = 0; i < capacity; i++) {
      const u = x + 21 + i * 23;
      const a = i < boosters ? 1 : .24;
      for (const y of [39, 46]) {
        line(u, y + 5, u + 7, y, 3, boost ? GREEN : ICE, a);
        line(u + 7, y, u + 14, y + 5, 3, boost ? GREEN : ICE, a);
      }
    }
  }

  // The sight on the target shows lock. Only selection belongs here.
  function weapon(x, model, count, capacity, armed) {
    const c = armed ? WHITE : ICE;
    const alpha = armed || count ? 1 : .35;
    quad(x, 3, x + 124, 5, x + 112, 58, x - 9, 56, GLASS, .82);
    if (armed) quad(x, 3, x + 124, 5, x + 112, 58, x - 9, 56, c, .12);
    line(x, 3, x + 124, 5, 1, BLUE, .75);
    line(x - 9, 56, x + 112, 58, armed ? 3 : 1, c, armed ? 1 : .65);
    line(x + 112, 58, x + 124, 5, 1, c, .6);
    model(x + 34, 26, c, alpha * (armed ? 1.25 : 1));
    number(count, x + 100, 14, 1.24, count || armed ? WHITE : DIM);
    const n = Math.max(capacity, count);
    for (let i = 0; i < n; i++) {
      const u = x + 6 + 100 * i / n, w = 100 / n - 2;
      quad(u, 44, u + w, 44, u + w - 2, 49, u - 2, 49, c, i < count ? .96 : .23);
    }
    if (armed) {
      tri(x + 42, 60, x + 61, 60, x + 51, 67, c);
      line(x, 3, x - 9, 56, 2.5, c);
    }
  }

  const plotted = new Set();
  function radar(x, o) {
    const { me, camera, hectors, walkerSeen } = o;
    if (!me) return;
    const y = 51, r = 46;
    const m = camera.matrixWorld.elements;
    const yaw = Math.atan2(-m[8], -m[10]);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (let i = 0; i < 64; i++) {
      const a = TAU * i / 64, b = TAU * (i + 1) / 64;
      const ax = Math.sin(a), ay = -Math.cos(a), bx = Math.sin(b), by = -Math.cos(b);
      tri(x, y, x + ax*r, y + ay*r, x + bx*r, y + by*r, GLASS, .78);
      if (i < 8 || i >= 56) tri(x, y, x + ax*r, y + ay*r, x + bx*r, y + by*r, BLUE, .16);
      for (const radius of [r/3, 2*r/3, r]) {
        line(x + ax*radius, y + ay*radius, x + bx*radius, y + by*radius,
          radius === r ? 1.35 : .85, ICE, radius === r ? .78 : .29);
      }
      if (!(i % 4)) line(x + ax*44, y + ay*44, x + ax*49, y + ay*49, 1.4, BLUE);
    }
    tri(x - 4, y - 51, x + 4, y - 51, x, y - 44, WHITE);
    // Up is the view. Avara headings grow leftward. The centre arrow is the legs.
    const turn = yaw - me.heading;
    const dx = Math.sin(turn), dy = -Math.cos(turn);
    const c = Math.cos(turn) < -.17 ? AMBER : WHITE;
    tri(x + dx*8, y + dy*8, x - dx*4 + dy*4, y - dy*4 - dx*4, x - dx*4 - dy*4, y - dy*4 + dx*4, c);

    plotted.clear();
    function mark(id, wx, wz, kind, alpha = 1) {
      const u = wx - me.x, v = wz - me.z;
      if (plotted.has(id) || u*u + v*v > RANGE*RANGE) return;
      plotted.add(id);
      const px = x + (sin*v - cos*u) * 42/RANGE;
      const py = y - (sin*u + cos*v) * 42/RANGE;
      if (kind === "scout") {
        for (const s of [-1, 1]) {
          line(px, py - 4, px + s*4, py, 1.5, AMBER);
          line(px + s*4, py, px, py + 4, 1.5, AMBER);
        }
      } else if (kind === "friend") {
        quad(px-3, py-3, px+3, py-3, px+3, py+3, px-3, py+3, ICE, alpha);
      } else {
        tri(px, py-5, px+5, py+4, px-5, py+4, GLASS);
        tri(px, py-4, px+4, py+3, px-4, py+3, RED, alpha);
      }
    }
    for (const b of o.radar) {
      if (b.what !== "friend" || b.slot !== o.mySlot) mark(b.id, b.pos[0], b.pos[2], b.what);
    }
    // Local contacts work without a scout. Reuse the game's per-tick wall test.
    for (const h of hectors.values()) {
      if (h.slot === o.mySlot || plotted.has(h.id)) continue;
      const u = h.x - me.x, v = h.z - me.z;
      if (u*u + v*v <= RANGE*RANGE && walkerSeen(h)) {
        mark(h.id, h.x, h.z, me.team && h.team === me.team ? "friend" : "enemy");
      }
    }
    for (const b of o.spotted) mark(b.id, b.pos[0], b.pos[2], "enemy", clamp(1 - b.age/180));
  }

  let previousYaw = 0, previousPitch = 0, sway = 0, lift = 0;
  function update(o) {
    const h = o.hud, dt = o.dt;
    const show = !o.hidden && !!h?.alive;
    root.visible = show;
    if (!show) { last = null; return; }
    clock += dt;
    const f = clamp(h.shields / (h.maxShields || 1)), e = clamp(h.energy / (h.maxEnergy || 1));
    const boost = h.boostLeft > 0;
    const cam = o.camera, m = cam.matrixWorld.elements;
    const yaw = Math.atan2(-m[8], -m[10]), pitch = -m[9];
    if (last === null) {
      trail = f;
      hold = flash = sway = lift = 0;
    } else {
      if (f < last - .005) { hold = .32; flash = .18; }
      const decay = Math.exp(-dt * 10);
      sway = THREE.MathUtils.clamp(sway * decay - 12 * Math.sin(yaw - previousYaw), -5, 5);
      lift = THREE.MathUtils.clamp(lift * decay - 12 * (pitch - previousPitch), -4, 4);
    }
    previousYaw = yaw; previousPitch = pitch;
    last = f;
    hold = Math.max(0, hold - dt);
    flash = Math.max(0, flash - dt);
    trail = Math.max(f, trail - (hold ? 0 : dt * 1.2));

    // Keep the eye clear as aspect ratio and lens change. A few pixels of lag
    // and shield kick are private to the visor, never applied to aim.
    const scale = Math.min(innerWidth / 1180, innerHeight / 720, 1.7);
    const unit = 20 * Math.tan(cam.fov * Math.PI / 360) / innerHeight;
    const edge = Math.min(innerWidth / (2 * scale) - 28, 770);
    root.scale.setScalar(scale * unit);
    root.position.set(sway * scale * unit, unit * (innerHeight/2 - (21 + lift + flash*12) * scale), -10);

    const pulse = .83 + .17 * Math.sin(clock * 9);
    const [mMax, gMax, bMax] = CAPACITY[o.hull] ?? CAPACITY[0];
    const shield = flash > .1 ? WHITE : f <= .25 ? RED : f <= .5 ? AMBER : boost ? GREEN : ICE;
    shields(f, shield, f <= .25 || boost ? pulse : 1);
    radar(-edge + 51, o);
    power(-edge + 111, e, h.boosters, bMax, boost, e <= .25 || boost ? pulse : 1);
    weapon(edge - 253, missile, h.missiles, mMax, h.armed === 2);
    weapon(edge - 124, grenade, h.grenades, gMax, h.armed === 1);
    if (h.lives > 0) {
      const x = -edge + 258;
      quad(x-14, 36, x+58, 36, x+52, 57, x-19, 57, GLASS, .74);
      quad(x-10, 45, x, 39, x+10, 45, x, 50, ICE);
      for (const s of [-1,1]) tri(x+s*10, 46, x+s*5, 50, x+s*9, 55, ICE);
      number(h.lives, x+43, 40, .73, WHITE);
    }
    finish();
  }
  return { update };
}
