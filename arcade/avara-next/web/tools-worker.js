// The page side of tools.js: tools.wasm in a Worker, so a check that plays minutes of bot
// matches doesn't stall the page. One job at a time.
import { loadTools } from "./tools.js";

let tools = null;
onmessage = async ({ data: { id, op, levelJson, opts } }) => {
  try {
    tools ??= await loadTools(new URL("./tools.wasm", import.meta.url));
    const value = op === "check" ? tools.check(levelJson, opts) : tools.playtest(levelJson, opts);
    postMessage({ id, ok: true, value });
  } catch (e) {
    postMessage({ id, ok: false, error: String(e?.message ?? e) });
  }
};
