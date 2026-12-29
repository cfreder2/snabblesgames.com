// The check page (check.html; docs/COMMUNITY.md, step 3), in its own file so the page runs
// under a Content-Security-Policy with no inline script.
// The check page (docs/COMMUNITY.md, step 3): while it is open, check_level and playtest
// run here, in this browser, and the results go back to the agent that asked. It checks
// the level once when it opens. Everything it says is plain text, for agents to read.
import { linkToken, linkBase, connectLevel, answerJob, runTools } from "./levellink.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A version number as the relay sends it, or null: never markup. */
const ver = (v) => (Number.isInteger(v) ? v : Number.isInteger(Number(v)) && v !== null && v !== "" ? Number(v) : null);
const state = (text, cls = "") => { $("#state").textContent = text; $("#state").className = cls; };
let level = null, version = null, conn = null, busy = false;
window.__avaraCheck = { ready: false, running: false, result: null, version: null };

function show(kind, result, v, opts) {
  v = ver(v);
  if (v != null && v !== version) return;
  if (kind === "playtest") {
    $("#out").innerHTML = `<h2>Bot match${v != null ? ` (version ${v})` : ""}</h2><pre>${esc(typeof result === "string" ? result : result?.output ?? "")}</pre>`;
    return;
  }
  const line = (m) => (typeof m === "string" ? m : m.msg);
  const list = (arr, cls) => (arr?.length ? `<ul>${arr.map((m) => `<li class="${cls}">${esc(line(m))}</li>`).join("")}</ul>` : `<p class="dim">none</p>`);
  if (!result || typeof result !== "object") return;
  const ok = result.ok === true;
  $("#out").innerHTML = `<h2>Check${v != null ? ` of version ${v}` : ""}: ${ok ? "loads and plays" : "has problems"} · ${result.errors?.length ?? 0} errors, ${result.warnings?.length ?? 0} warnings</h2>`
    + `<p class="dim">${opts && Object.keys(opts).length ? `options ${esc(JSON.stringify(opts))}` : "default options: 120 s, 3 seeds, 6 bots"}</p>`
    + `<h2>Errors</h2>${list(result.errors, "error")}<h2>Warnings</h2>${list(result.warnings, "warning")}<h2>How bots played it</h2>${list(result.notes, "note")}`;
  window.__avaraCheck.result = result; window.__avaraCheck.version = v;
}

async function checkNow() {
  if (busy) return;
  busy = true; $("#run").disabled = true; window.__avaraCheck.running = true;
  $("#busy").textContent = "running a check…";
  try {
    const r = await fetch(`${linkBase}/level.json`, { cache: "no-store" });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `the level didn't load (${r.status})`);
    const v = Number(r.headers.get("x-level-version"));
    const raw = await runTools("check", await r.text(), {});
    conn?.send({ type: "checked", version: v, opts: {}, raw });
    show("check", raw, v, {});
    $("#busy").textContent = `checked version ${v} at ${new Date().toLocaleTimeString()}`;
  } catch (e) {
    $("#busy").textContent = `the check failed: ${e.message}`;
  } finally {
    busy = false; $("#run").disabled = false; window.__avaraCheck.running = false;
  }
}

if (!linkToken) {
  state("This page needs a level's private link (?link=…): ask for one with editor_url.", "off");
} else if (!(await fetch(`${linkBase}/check`, { cache: "no-store" }).then((r) => r.ok).catch(() => false))) {
  state("This link has run out (links last a day) or was never made: ask for new ones with editor_url.", "off");
} else {
  $("#run").onclick = checkNow;
  conn = connectLevel((event, data) => {
    if (event === "hello") {
      level = String(data.level ?? ""); version = ver(data.version);
      $("#title").textContent = `Level check: ${level}`;
      document.title = `Check ${level} · Avara Next`;
      state(`Connected to ${level} (version ${version}). Checks and bot matches for it run in this tab: keep it open.`, "on");
      window.__avaraCheck.ready = true;
      if (!window.__avaraCheck.result) checkNow();
    } else if (event === "change") {
      version = ver(data.version);
      window.__avaraCheck.result = null;
      $("#out").textContent = "Level changed. Run the check again.";
      state(`Connected to ${level} (version ${version}, changed by ${data.author}: ${data.summary}). Checks run in this tab: keep it open.`, "on");
    } else if (event === "check") {
      show("check", data.result, data.result?.version);
    } else if (event === "job") {
      busy = true; $("#run").disabled = true; window.__avaraCheck.running = true;
      answerJob(conn, data, (text, job, value) => {
        $("#busy").textContent = text;
        if (job && value != null) show(job.op, value, job.version, job.opts);
        if (job) { busy = false; $("#run").disabled = false; window.__avaraCheck.running = false; }
      });
    } else if (event === "closed") {
      state("Lost the connection; trying again… (if the link has run out, ask for new ones with editor_url)", "off");
      window.__avaraCheck.ready = false;
    }
  }, { runner: true });
}
