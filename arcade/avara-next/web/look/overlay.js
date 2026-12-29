// The layer drawn over the view: a scene of its own and a camera at the eye that keeps the
// view's lens. post.js draws it into a target cleared to nothing (4× MSAA) and lays it over
// the world after anti-aliasing and before bloom and the tone map, so its bright edges glow
// and walls never cut into it. The visor and the respawn countdown
// (countdown.js) put their parts in it.
import * as THREE from "three/webgpu";

/** Returns { scene, camera, follow(view) }: call follow with the main camera each frame. */
export function buildOverlay() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 80);
  // Cleared to nothing, so it can be laid over.
  let clearAlpha = 1;
  scene.onBeforeRender = (r) => { clearAlpha = r.getClearAlpha(); r.setClearAlpha(0); };
  scene.onAfterRender = (r) => { r.setClearAlpha(clearAlpha); };
  function follow(view) {
    if (camera.fov !== view.fov || camera.aspect !== view.aspect) {
      camera.fov = view.fov; camera.aspect = view.aspect; camera.updateProjectionMatrix();
    }
  }
  return { scene, camera, follow };
}
