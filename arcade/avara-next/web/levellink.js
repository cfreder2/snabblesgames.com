// A page opened on a level's private link (relay/levels.js): ?link=<token>, and ?api=<the
// relay> when it isn't the deployed one (local testing). The game, the editor page and the
// check page use it to read the level, hear its changes, and, if they run checks, to run
// check_level's and playtest's jobs (tools.wasm in a Worker) and send the results back.
import { relayFor } from "./config.js";

const q = new URLSearchParams(location.search);
/** The token, or null when the page isn't on a link. */
export const linkToken = (() => { const t = q.get("link"); return t && /^[0-9a-f]{64}\.[\w-]{16,64}$/.test(t) ? t : null; })();
// ?api= only when it names an allowed relay (config.js): a link can't point a page at another server.
const api = relayFor(q.get("api"));
/** The link's base address: GET it for the level as the editor wants it, `/level.json`, `/assets/…`, `/check`; POST `/tool/<name>`. */
export const linkBase = linkToken ? `${api}/level/${linkToken}` : null;
/** The relay this link is on (for /schema). */
export const linkApi = api;

/**
 * Keeps a WebSocket to the level open (reconnecting) and calls on(event, data) for every
 * message: hello { level, version, kind }, change { version, author, summary, ids },
 * check { level, result }, job (only for runners). Returns { send, close, runner(on) }.
 */
export function connectLevel(on, { runner = false } = {}) {
  let ws = null, closed = false, wait = 1000, isRunner = runner;
  const open = () => {
    ws = new WebSocket(`${linkBase.replace(/^http/, "ws")}/ws`);
    ws.onopen = () => { wait = 1000; if (isRunner) ws.send(JSON.stringify({ type: "runner", on: true })); on("open", null); };
    ws.onmessage = (e) => { try { const m = JSON.parse(e.data); on(m.event, m.data); } catch (err) { console.error(err); } };
    ws.onclose = () => { on("closed", null); if (!closed) setTimeout(open, wait = Math.min(wait * 2, 15000)); };
  };
  open();
  return {
    send: (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); },
    runner(onOff) { isRunner = onOff; if (ws?.readyState === 1) ws.send(JSON.stringify({ type: "runner", on: onOff })); },
    close() { closed = true; ws?.close(); },
  };
}

let worker = null, nextId = 1;
const waiting = new Map();
/** Runs `op` ("check" or "playtest") on level JSON text in a Worker with tools.wasm. */
export function runTools(op, levelJson, opts = {}) {
  if (!worker) {
    worker = new Worker(new URL("./tools-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: { id, ok, value, error } }) => { const w = waiting.get(id); if (!w) return; waiting.delete(id); ok ? w.resolve(value) : w.reject(new Error(error)); };
    worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || "the check's worker failed")); waiting.clear(); worker = null; };
  }
  const id = nextId++;
  return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker.postMessage({ id, op, levelJson, opts }); });
}

/** Answers one job from the level: runs it here and sends the result back. onState(text) says what is happening. */
export async function answerJob(conn, job, onState = () => {}) {
  try {
    let text = job.levelJson;
    if (text == null) {
      const response = await fetch(`${linkBase}/level.json`, { cache: "no-store" });
      if (!response.ok || response.headers.get("x-level-version") !== String(job.version)) {
        throw new Error("Could not fetch the requested level revision. Run the check again.");
      }
      text = await response.text();
    }
    onState(job.op === "check" ? "running a check…" : "running a bot match…");
    const t0 = performance.now();
    const value = await runTools(job.op, text, job.opts ?? {});
    conn.send({ type: "result", id: job.id, ok: true, value });
    onState(`${job.op === "check" ? "check" : "bot match"} done in ${((performance.now() - t0) / 1000).toFixed(1)} s`, job, value);
  } catch (e) {
    conn.send({ type: "result", id: job.id, ok: false, error: String(e?.message ?? e) });
    onState(`failed: ${e?.message ?? e}`, job, null);
  }
}
