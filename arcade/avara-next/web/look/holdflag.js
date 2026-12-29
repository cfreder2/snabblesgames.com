// Hold the flag ("mode": "flag"): the one flag in the world, gold, with a beam of light
// standing over it while it lies loose so it can be found from anywhere, worn on the back
// of whoever carries it. It reads Match.game(); it changes nothing. (The bar and markers
// are objective.js's.)
import * as THREE from "three/webgpu";
import { uniform, vec3, float, abs, dot, normalize, cameraPosition, positionWorld, normalWorld, positionLocal, smoothstep } from "three/tsl";
import { makeFlag } from "./ctf.js";

export const FLAG_HEX = "#ffc83a";

export function buildHoldFlag(scene) {
  const flag = makeFlag(FLAG_HEX);
  flag.scale.setScalar(1.25);
  scene.add(flag);
  // The beam: a tall column of light, brightest at the foot and down its middle, fading to
  // nothing at its silhouette (a flat-edged tube reads as a card standing in the air), with
  // a brighter core inside a wider soft sheath.
  const strength = uniform(0.55);
  const beamMat = (k, edge) => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const facing = abs(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))));
    const up = positionLocal.y.div(40).clamp(0, 1);
    const fall = float(1).sub(up).pow(1.6).mul(smoothstep(0, 0.6, positionLocal.y));
    m.colorNode = vec3(1, 0.78, 0.3).mul(facing.pow(edge)).mul(fall).mul(strength).mul(k);
    return m;
  };
  const beam = new THREE.Group();
  beam.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 40, 16, 1, true).translate(0, 20, 0), beamMat(1.1, 1.2)));
  beam.add(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 40, 20, 1, true).translate(0, 20, 0), beamMat(0.45, 2.5)));
  beam.traverse((o) => o.layers.set(1));
  beam.layers.set(1); // the floor's mirror skips it
  scene.add(beam);

  /** gs: Match.game(); carrierObject(slot): the walker's object (origin at the head, facing +z) or null; t: seconds. */
  function update(gs, carrierObject, t) {
    const carried = gs.carrier < 255;
    const host = carried ? carrierObject(gs.carrier) : null;
    if (carried && host) {
      if (flag.parent !== host) host.add(flag);
      flag.visible = true;
      flag.position.set(0, -0.35, -0.6); // worn on the back, leaning back a little
      flag.rotation.set(-0.15, Math.PI / 2, 0);
      flag.scale.setScalar(0.8);
    } else if (carried) {
      flag.visible = false;
    } else {
      if (flag.parent !== scene) scene.add(flag);
      flag.visible = true;
      flag.position.set(gs.item[0], gs.item[1], gs.item[2]);
      flag.rotation.set(0, t * 0.6, 0);
      flag.scale.setScalar(1.25);
    }
    beam.visible = !carried && gs.phase !== 2;
    beam.position.set(gs.item[0], gs.item[1], gs.item[2]);
    strength.value = 0.48 + 0.1 * Math.sin(t * 3); // under half a pulse a second: no flashing
    flag.userData.wave(t, carried);
  }
  return { update };
}
