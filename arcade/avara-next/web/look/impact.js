// A blast's weight on screen, scaled by its power (a grenade small, a barrage missile big):
// a low-poly fireball, a shock ring running over the ground, chunky smoke rising, a scorch
// left on the floor, and the camera shaken by how big and how near it was. main.js calls
// blast() for each blast it draws, update() each frame, and shake() round its render.
import * as THREE from "three/webgpu";

const FIRE = 10, RINGS = 10, SMOKE = 48, SCORCH = 24;

export function createImpacts(scene, { frozen = false } = {}) {
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const puff = new THREE.IcosahedronGeometry(1, 0);
  const ringG = new THREE.RingGeometry(0.946, 1, 48, 1);
  ringG.rotateX(-Math.PI / 2);
  const discG = new THREE.CircleGeometry(1, 32);
  discG.rotateX(-Math.PI / 2);

  const add = (geo, mat, order = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
    return m;
  };
  const glow = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

  // One bounded batch for all hot fragments. The stretched octahedra follow
  // their velocity as drag slows them and gravity bends their paths.
  const count = 240;
  const streaks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), glow(0xffffff), count);
  streaks.frustumCulled = false;
  streaks.renderOrder = 3;
  streaks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  streaks.count = 0;
  scene.add(streaks);
  const sparks = Array.from({length:count}, () => ({
    pos:new THREE.Vector3(), v:new THREE.Vector3(), life:0, age:0,
  }));
  const pose = new THREE.Object3D(), axis = new THREE.Vector3(0,1,0);
  const dir = new THREE.Vector3(), tint = new THREE.Color();
  let cursor = 0;
  function scatter(at, missile, nearFloor, radius, ground) {
    const phase = Math.random()*Math.PI*2;
    for (let i=0; i<(missile ? 16 : 24); i++) {
      const s = sparks[cursor++ % count];
      const a = phase + i*2.4, y = Math.random()*(nearFloor ? .96 : 1.9) - (nearFloor ? 0 : .95);
      const h = Math.sqrt(1-y*y);
      s.pos.set(...at);
      s.v.set(h*Math.cos(a),y,h*Math.sin(a)).multiplyScalar((9+13*Math.random())*Math.sqrt(radius));
      s.life = (missile ? .33 : .48)*(.7+Math.random()*.6);
      s.age = 0;
      s.missile = missile;
      s.floor = ground ?? -Infinity;
    }
  }
  function drift(dt) {
    let n = 0;
    for (const s of sparks) {
      if (s.age >= s.life) continue;
      s.age += dt;
      const k = s.age/s.life;
      if (k >= 1) continue;
      s.v.multiplyScalar(Math.exp(-3.5*dt));
      s.v.y -= 12*dt;
      s.pos.addScaledVector(s.v,dt);
      if (s.pos.y < s.floor) { s.age = s.life; continue; }
      pose.position.copy(s.pos);
      pose.quaternion.setFromUnitVectors(axis,dir.copy(s.v).normalize());
      const width = .032*(1-k);
      pose.scale.set(width,s.v.length()*(s.missile ? .038 : .018)*(1-k),width);
      pose.updateMatrix();
      streaks.setMatrixAt(n,pose.matrix);
      tint.setRGB(4, (s.missile ? 3 : 1.6)*(1-k), (s.missile ? 1.8 : .3)*(1-k)**2);
      streaks.setColorAt(n++,tint.multiplyScalar(1-k));
    }
    streaks.visible = n>0;
    streaks.count = n;
    if (n) streaks.instanceMatrix.needsUpdate = streaks.instanceColor.needsUpdate = true;
  }

  // Bake a broken crown of expanding gas into one mesh. The lobes overlap
  // additively near the ignition point, then separate visually at the rim.
  const crown = new THREE.BufferGeometry();
  const points = [];
  for (let i=0;i<9;i++) {
    const a = i*2.4, y = .2*(i-4), r = Math.sqrt(1-y*y);
    const lobe = puff.clone().scale(.56,.66,.56)
      .translate(.78*r*Math.cos(a),.78*y,.78*r*Math.sin(a));
    points.push(...lobe.attributes.position.array);
  }
  crown.setAttribute("position",new THREE.Float32BufferAttribute(points,3));

  // Fireballs: a white-hot core inside an orange shell.
  const fires = Array.from({ length: FIRE }, () => ({
    core: add(ball, glow(0xfff1c8), 2), shell: add(crown, glow(0xff7a28), 2), age: 1, life: 0, r: 0,
  }));
  const rings = Array.from({ length: RINGS }, () => ({ m: add(ringG, glow(frozen ? 0xcfe8ff : 0xffd2a0), 1), age: 1, life: 0, r: 0 }));
  const smoke = Array.from({ length: SMOKE }, () => ({
    m: add(puff, new THREE.MeshLambertMaterial({ color: 0x30353c, transparent: true, depthWrite: false, flatShading: true }), 1),
    age: 1, life: 0, r: 0, v: new THREE.Vector3(), spin: 0,
  }));
  // A scorch: dark in the middle, gone at the edge (a radial texture).
  const tex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d"), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, frozen ? "rgba(6,14,22,0.85)" : "rgba(10,8,6,0.85)");
    grad.addColorStop(0.45, frozen ? "rgba(20,40,55,0.55)" : "rgba(25,20,15,0.5)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const scorches = Array.from({ length: SCORCH }, () => ({
    m: add(discG, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0),
    age: 1, life: 0,
  }));
  let nf = 0, nr = 0, ns = 0, nc = 0;
  const onGround = (at, ground, p) => ground !== null && at[1] - ground < 1.5 + 0.3 * p;
  let trauma = 0, clock = 0;
  let rumbleLeft = 0, rumbleK = 0;
  /** A long shake (a quake): the camera held shaking at `k` (0..1) for `seconds`, easing off at the end. */
  function rumble(k, seconds) { rumbleK = Math.max(rumbleLeft > 0 ? rumbleK : 0, Math.min(1, k)); rumbleLeft = Math.max(rumbleLeft, seconds); }

  /** A blast of `power` (Avara's: a grenade 2.25, a missile 1, a barrage's 6) at `at`;
   *  `ground` the floor's height under it (null: none near), `eye` where the camera is. */
  function blast(at, power, ground, eye, weapon = null) {
    const p = Math.max(0.5, power), R = 0.62 * Math.pow(p, 0.75); // a barrage's 2.4 m, a grenade's 1.1
    const f = fires[nf++ % FIRE];
    const missile = weapon === "missile";
    f.missile = missile;
    if (weapon) scatter(at, missile, onGround(at, ground, p), R, ground);
    f.core.material.color.setRGB(3, missile ? 2.8 : 1.7, missile ? 2.3 : .5);
    f.age = 0; f.life = 0.22 + 0.07 * p; f.r = R; f.tall = onGround(at, ground, p) ? 1.25 : 1;
    if (missile) { f.life *= .82; f.r *= 1.24; f.tall *= 1.2; }
    f.core.position.set(...at); f.shell.position.set(...at);
    f.core.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    f.shell.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    if (onGround(at, ground, p) && (weapon || p >= 1.5)) {
      const r = rings[nr++ % RINGS];
      r.m.material.color.setHex(frozen || missile ? 0xcfe8ff : 0xffbc67);
      r.age = 0; r.life = 0.35 + 0.03 * p; r.r = 2.2 * Math.sqrt(p) * 1.6;
      r.m.position.set(at[0], ground + 0.06, at[2]);
      const s = scorches[nc++ % SCORCH];
      s.age = 0; s.life = 18;
      s.m.position.set(at[0], ground + 0.025, at[2]);
      s.m.rotation.y = Math.random() * 6.28;
      const sr = 0.7 * Math.sqrt(p) + 0.4;
      s.m.scale.set(sr, 1, sr);
    }
    // Smoke: more and bigger for a big blast, rising and spreading.
    const puffs = Math.min(10, Math.max(weapon ? 6 : 2, Math.round(p * 1.6)));
    for (let i = 0; i < puffs; i++) {
      const s = smoke[ns++ % SMOKE];
      const a = i * 2.4 + Math.random() * .5, out = (.35 + Math.random() * .55) * R;
      s.m.visible = false;
      s.m.material.emissive.setHex(missile ? 0xffb465 : 0xff5a13);
      s.age = -i * 0.014; s.life = 1.6 + p * 0.25 + Math.random() * 0.6; s.r = R * (0.45 + Math.random() * 0.35);
      s.m.position.set(at[0] + Math.cos(a) * out, Math.max(at[1], (ground ?? at[1]) + 0.3) + Math.random() * R * 0.4, at[2] + Math.sin(a) * out);
      s.v.set(Math.cos(a) * (0.4 + Math.random()), 1.2 + Math.random() * 1.4 + p * 0.15, Math.sin(a) * (0.4 + Math.random()));
      s.spin = (Math.random() - 0.5) * 1.5;
    }
    // The camera's share: how big, and how near.
    const d = Math.hypot(at[0] - eye.x, at[1] - eye.y, at[2] - eye.z);
    const reach = 6 + 2.5 * p;
    trauma = Math.min(1, trauma + Math.min(1, p / 6.5) / (1 + (d / reach) * (d / reach)));
  }

  function update(dt) {
    drift(dt);
    clock += dt;
    trauma = Math.max(0, trauma - dt * 1.3);
    if (rumbleLeft > 0) { rumbleLeft -= dt; trauma = Math.max(trauma, rumbleK * Math.min(1, rumbleLeft / 0.4 + 0.25)); }
    for (const f of fires) {
      if (f.age >= f.life) { f.core.visible = f.shell.visible = false; continue; }
      f.age += dt;
      const k = Math.min(1, f.age / f.life);
      const grow = 1 - Math.pow(1 - k, 3);
      f.core.visible = f.shell.visible = true;
      f.core.scale.setScalar(f.r * (0.38 + 0.48 * Math.sin(Math.PI * Math.sqrt(k))));
      const sh = f.r * (0.5 + 0.9 * grow);
      f.shell.scale.set(sh, sh * f.tall, sh); // on the ground it heaves up, taller than wide
      f.core.material.opacity = Math.max(0, 1 - k * 1.4);
      f.shell.material.opacity = Math.max(0, 0.68 * (1 - k));
      f.shell.material.color.setRGB(1.25, (f.missile ? .61 : .25) * (1-k), (f.missile ? .25 : .04) * (1-k));
    }
    for (const r of rings) {
      if (r.age >= r.life) { r.m.visible = false; continue; }
      r.age += dt;
      const k = Math.min(1, r.age / r.life);
      r.m.visible = true;
      const s = r.r * (0.15 + 0.85 * (1 - Math.pow(1 - k, 2)));
      r.m.scale.set(s, 1, s);
      r.m.material.opacity = 0.9 * (1 - k);
    }
    for (const s of smoke) {
      if (s.age >= s.life) { s.m.visible = false; continue; }
      s.age += dt;
      if (s.age < 0) continue;
      s.m.material.emissiveIntensity = 2.6 * Math.max(0, 1-s.age/.42)**2;
      const k = s.age / s.life;
      s.m.visible = true;
      s.m.position.addScaledVector(s.v, dt);
      s.v.multiplyScalar(Math.pow(0.55, dt));
      s.m.rotation.y += s.spin * dt;
      s.m.rotation.x += s.spin * 0.6 * dt;
      s.m.scale.setScalar(s.r * (0.6 + 1.6 * Math.sqrt(k)));
      s.m.material.opacity = 0.61 * Math.min(1, s.age / 0.055) * (1 - k) * (1 - k);
      const g = 0.19 + 0.25 * k; // dark and hot-smudged at first, greying as it thins
      s.m.material.color.setRGB(g * 0.95, g, g * 1.08);
    }
    for (const s of scorches) {
      if (s.age >= s.life) { s.m.visible = false; continue; }
      s.age += dt;
      s.m.visible = true;
      s.m.material.opacity = Math.min(1, (s.life - s.age) / 4);
    }
  }

  /** Shakes `camera` for one render: call with on = true before it and false after. */
  const saved = { pos: new THREE.Vector3(), q: new THREE.Quaternion() };
  const e = new THREE.Euler(), dq = new THREE.Quaternion();
  function shake(camera, on) {
    if (!on) { if (saved.on) { camera.position.copy(saved.pos); camera.quaternion.copy(saved.q); saved.on = false; } return; }
    const s = trauma * trauma;
    if (s < 1e-4) return;
    saved.pos.copy(camera.position); saved.q.copy(camera.quaternion); saved.on = true;
    const n = (a, b) => Math.sin(clock * a + b) * 0.6 + Math.sin(clock * a * 2.17 + b * 1.7) * 0.4;
    camera.position.x += 0.22 * s * n(29, 0.3);
    camera.position.y += 0.22 * s * n(33, 1.9);
    camera.position.z += 0.22 * s * n(31, 4.1);
    e.set(0.03 * s * n(37, 2.2), 0.03 * s * n(27, 5.3), 0.045 * s * n(23, 0.9));
    camera.quaternion.multiply(dq.setFromEuler(e));
  }

  return { blast, update, shake, rumble };
}
