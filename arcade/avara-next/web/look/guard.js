// When the game can't go on: the renderer that never starts, the 3D view lost, a level
// shader the GPU rejects, the simulation stopped. Each says so plainly, with what to do
// (docs/COMMUNITY.md promises the shader and lost-view parts), instead of a frozen screen.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const GL_TRIED = "avaraNext.glTried";
const PLAIN = "avaraNext.plainShaders";

/** This page again, with `set` added to its address and `drop` taken out of it. */
export function reloadUrl({ set = {}, drop = [] } = {}) {
  const u = new URL(location.href);
  for (const k of drop) u.searchParams.delete(k);
  for (const [k, v] of Object.entries(set)) u.searchParams.set(k, v);
  return u.href.replace(/=(?=&|$)/g, "");
}

/** The GPU, as the browser names it ("" if it won't). */
export function gpuName(renderer) {
  try {
    const b = renderer?.backend;
    const info = b?.device?.adapterInfo;
    if (info) return [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(" ") || "WebGPU";
    const gl = b?.gl;
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    }
  } catch { /* nothing to tell */ }
  return "";
}

let shown = null;
/**
 * A card over everything: a title, a line or two, details to copy (pre-formatted), and
 * buttons ({ label, go: () => void, primary }). The loading screen, if it is up, gives way.
 */
export function showFatal({ title, text, details = "", actions = [] }) {
  if (shown) return shown;
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* */ }
  const el = document.createElement("div");
  el.id = "fatal";
  el.setAttribute("role", "alertdialog");
  el.innerHTML = `<section>
    <h2>${esc(title)}</h2>
    <p>${esc(text)}</p>
    ${details ? `<details><summary>Details</summary><pre>${esc(details)}</pre></details>` : ""}
    <nav>${actions.map((a, i) => `<button data-i="${i}" class="${a.primary ? "primary" : ""}">${esc(a.label)}</button>`).join("")}</nav>
  </section>`;
  el.addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) actions[Number(b.dataset.i)].go(); });
  addEventListener("keydown", (e) => { if (shown && e.key === "Escape") e.stopImmediatePropagation(); }, true);
  document.body.appendChild(el);
  document.getElementById("loading")?.classList.add("done");
  el.querySelector("button")?.focus();
  shown = el;
  return el;
}

/** Reload, and reload without level shaders. */
export const reloadActions = (withPlain = false) => [
  { label: "Reload", primary: true, go: () => { try { sessionStorage.removeItem(PLAIN); } catch { /* */ } location.reload(); } },
  ...(withPlain ? [{ label: "Reload without level shaders", go: () => { try { sessionStorage.setItem(PLAIN, "1"); } catch { /* */ } location.href = reloadUrl({ set: { plain: "" } }); } }] : []),
];

/**
 * renderer.init(), but never a hang: after `ms` (or an error) the page reloads once on the
 * WebGL2 fallback (?gl); on WebGL2 already, it says why and offers a reload.
 */
export async function startRenderer(renderer, { ms = 10000, webgl = false } = {}) {
  let timer;
  const timeout = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`the renderer didn't start in ${ms / 1000} s`)), ms); });
  try {
    await Promise.race([renderer.init(), timeout]);
    clearTimeout(timer);
    try { sessionStorage.removeItem(GL_TRIED); } catch { /* */ }
  } catch (e) {
    clearTimeout(timer);
    let tried = true;
    try { tried = sessionStorage.getItem(GL_TRIED) === "1"; } catch { /* */ }
    if (!webgl && !tried) {
      try { sessionStorage.setItem(GL_TRIED, "1"); } catch { /* */ }
      window.avaraLoading?.to(0.12, "Trying the WebGL renderer");
      location.replace(reloadUrl({ set: { gl: "" } }));
    } else {
      showFatal({
        title: "The 3D view couldn't start",
        text: "Your browser didn't give the game a GPU to draw with. Turning on hardware acceleration in the browser's settings, updating it, or trying another browser usually fixes this.",
        details: String(e?.message ?? e),
        actions: [{ label: "Try again", primary: true, go: () => { try { sessionStorage.removeItem(GL_TRIED); } catch { /* */ } location.href = reloadUrl({ drop: ["gl"] }); } }],
      });
    }
    await new Promise(() => {}); // the page goes, or stays on the card
  }
}

/** The 3D view lost (the GPU reset, the driver crashed, the tab was starved): offer reloads. */
export function watchDevice(renderer, onLost = () => {}) {
  renderer.onDeviceLost = (info) => {
    onLost(info);
    showFatal({
      title: "The 3D view was lost",
      text: "The graphics card stopped drawing for this page. Reload to go on. If it keeps happening on one level, reload without its level shaders.",
      details: [`${info?.api ?? ""} ${info?.message ?? ""}`.trim(), info?.reason ? `reason: ${info.reason}` : "", gpuName(renderer) ? `GPU: ${gpuName(renderer)}` : ""].filter(Boolean).join("\n"),
      actions: reloadActions(true),
    });
  };
}

/** The simulation (WASM) stopped: a bug in the game, not something the player did. */
export function simStopped(e, { renderer, level } = {}) {
  console.error("the simulation stopped:", e);
  showFatal({
    title: "The game stopped",
    text: "Something went wrong inside the game's simulation, so this match can't go on. Reload to start again. If you were in a match with others, they keep playing; you can rejoin.",
    details: [String(e?.stack ?? e?.message ?? e), level ? `level: ${level}` : "", gpuName(renderer) ? `GPU: ${gpuName(renderer)}` : "", navigator.userAgent].filter(Boolean).join("\n"),
    actions: reloadActions(false),
  });
}
