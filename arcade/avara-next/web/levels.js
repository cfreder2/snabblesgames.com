// The levels page (levels.html): Community Levels for everyone; a signed-in builder's own
// levels (make, edit, play, host for friends, publish, unpublish, rename, delete); and the
// text that connects an agent to the level tools. Everything goes to the relay
// (relay/hosted.js handleMe, relay/levels.js): GET /community, /c/<id>/…, and /mcp/me/…
// with the sign-in token (account.js).
import { API, CAN_SIGN_IN, SIGNIN_PAGE, account, signIn, signOut, finishSignIn, me } from "./account.js";
import { RELAY, gamePage, linkOrigins } from "./config.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A published level's id as the relay gives it: 64 hex digits, or nothing. */
const ID = /^[0-9a-f]{64}$/;
const q = new URLSearchParams(location.search);
const MCP = `${API}/mcp`;
const GAME = new URL("./look/", import.meta.url);
/** The game on `params`, keeping ?api (a local relay) on the way. */
const gameUrl = (params) => {
  const u = new URL(GAME);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v === true ? "" : v);
  if (API !== RELAY) u.searchParams.set("api", API);
  return u.href.replace(/=(?=&|$)/g, "");
};
const MODES = { deathmatch: "Deathmatch", flag: "Hold the flag", demolition: "Demolition", ctf: "Capture the flag" };
const modeName = (mode, teams) => (!mode ? "Free-for-all" : mode === "deathmatch" && teams ? "Team deathmatch" : MODES[mode] ?? mode);
const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const when = (t) => {
  if (!t) return "";
  const s = (Date.now() - t) / 1000;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

// ----- tabs -----
const TABS = ["community", "mine", "agent"];
function showTab(name) {
  if (!TABS.includes(name)) name = "community";
  for (const t of TABS) {
    $(`tab-${t}`).hidden = t !== name;
    document.querySelector(`[data-tab="${t}"]`).setAttribute("aria-selected", String(t === name));
  }
  if (location.hash.slice(1) !== name && !/^#c-/.test(location.hash)) history.replaceState(null, "", `#${name}`);
  if (name === "mine") loadMine();
  promo(name === "agent");
}

// ----- the clip on Connect your agent -----
// Muted and looping, it plays while its tab is shown, unless the browser asks for reduced
// motion: then it waits on its poster with a play button. Either way a button pauses it.
const MOTION_OK = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let promoWanted = MOTION_OK;
function promo(shown) {
  const v = document.querySelector("#promo video"), b = document.querySelector("#promo .toggle");
  if (!v) return;
  const draw = () => { b.hidden = false; b.textContent = v.paused ? "Play the clip" : "Pause"; b.classList.toggle("big", v.paused && !promoWanted && v.currentTime === 0); };
  if (!b.dataset.ready) {
    b.dataset.ready = "1";
    v.autoplay = MOTION_OK;
    b.addEventListener("click", () => { promoWanted = v.paused; if (v.paused) v.play().catch(() => {}); else v.pause(); });
    v.addEventListener("play", draw);
    v.addEventListener("pause", draw);
  }
  if (shown && promoWanted) v.play().catch(draw); else v.pause();
  draw();
}
for (const b of document.querySelectorAll("[data-tab]")) b.addEventListener("click", () => showTab(b.dataset.tab));

// ----- who -----
function drawWho() {
  const a = account();
  $("who").innerHTML = !CAN_SIGN_IN
    ? `<a class="btn" href="${esc(SIGNIN_PAGE)}#mine">Sign in on the game's site</a>`
    : a
      ? `<span>Signed in${a.name ? ` as ${esc(a.name)}` : ""}</span><button data-act="sign-out">Sign out</button>`
      : `<button data-act="sign-in">Sign in</button>`;
}
const say = (text, bad = false) => { $("msg").textContent = text; $("msg").classList.toggle("bad", bad); };

// ----- Community Levels -----
let community = [];
// How a level was made, when the level server says (its edit log signs each edit "agent" or
// "person"): nothing is claimed when it doesn't.
const BUILT = { agent: "Built with an AI agent", hand: "Built by hand", both: "Built with an AI agent and by hand" };
const builtWith = (b) => (BUILT[b] ? `<div class="meta ai">${BUILT[b]}</div>` : "");
async function loadCommunity() {
  try {
    const r = await fetch(`${API}/community`, { cache: "no-store" });
    community = (await r.json()).levels ?? [];
  } catch {
    $("community").innerHTML = `<p class="muted">Couldn't reach the level server. Try again in a moment.</p>`;
    return;
  }
  const hi = /^#c-([0-9a-f]{64})$/.exec(location.hash)?.[1];
  community = community.filter((l) => ID.test(String(l.id)));
  $("community").innerHTML = community.length ? community.map((l) => `
    <article class="panel card${l.id === hi ? " hi" : ""}" id="c-${l.id}">
      <img src="${API}/c/${l.id}/picture.jpg" alt="" loading="lazy">
      <div class="body">
        <div class="title">${esc(l.title)}</div>
        <div class="meta">${esc(modeName(l.mode, l.teams))} · by ${esc(l.by)}${Number(l.plays) > 0 ? ` · played ${Math.floor(Number(l.plays))}×` : ""}</div>
        ${builtWith(l.built)}
        <div class="line">${esc(l.line)}</div>
        <div class="acts">
          <a class="btn primary" href="${esc(gameUrl({ level: `c-${l.id}`, play: true }))}">Play</a>
          <a class="btn" href="${esc(gameUrl({ level: `c-${l.id}`, host: true }))}" title="Start a match on it and invite friends">Host</a>
          <button class="report" data-act="report" data-id="${l.id}">Report</button>
        </div>
      </div>
    </article>`).join("") : `<p class="muted">No community levels yet. Build one with your agent and publish it.</p>`;
  if (hi) document.getElementById(`c-${hi}`)?.scrollIntoView({ block: "center" });
}

// Reports need sign-in (one per player per level; relay/admin.js). They're read by a
// person; enough of them hide the level until it's reviewed.
async function report(id, el) {
  if (!ID.test(id)) return;
  if (!account()) {
    if (!CAN_SIGN_IN) { location.href = `${SIGNIN_PAGE}#c-${id}`; return; }
    showTab("mine");
    say("Sign in to report a level (one report per player, so nobody can flood them), then report it from Community.", true);
    return;
  }
  const why = prompt("What's wrong with this level? (It's read by the person who checks levels. For a copyright claim, see the terms.)");
  if (why === null) return;
  try {
    await me("POST", `/report/${id}`, { why });
    el.textContent = "Reported";
    el.disabled = true;
  } catch (e) {
    el.textContent = e.status === 429 ? "Too many reports" : "Couldn't send";
    el.title = e.message;
  }
}

// ----- your levels -----
let mine = [];
let confirmDelete = null;
async function loadMine() {
  const a = account();
  $("mine-out").hidden = !!a || !CAN_SIGN_IN;
  $("mine-in").hidden = !a;
  $("mine-elsewhere").hidden = CAN_SIGN_IN;
  if (!a) return;
  try {
    mine = (await me("GET", "/levels")).levels ?? [];
    drawMine();
  } catch (e) {
    if (e.status === 401) { drawWho(); loadMine(); return; }
    say(e.message, true);
  }
}

function drawMine() {
  $("mine-empty").hidden = mine.length > 0;
  $("mine").innerHTML = mine.map((l) => {
    const STATE = { held: ["changed", "Waiting for review", "A person checks a builder's first levels before they appear in Community Levels"], hidden: ["changed", "Hidden for review", "Players reported it; it's hidden until a person reviews it"] };
    const st = l.published ? STATE[l.status] : null;
    const pub = !l.published ? `<span class="chip">Private</span>`
      : st ? `<span class="chip ${st[0]}" title="${esc(st[2])}">${esc(st[1])}</span>`
        : `<span class="chip pub" title="Published ${esc(new Date(l.published).toLocaleString())}">Published</span>`;
    const del = confirmDelete === l.name
      ? `<button class="bad" data-act="delete-yes" data-name="${esc(l.name)}">Delete it</button><button data-act="delete-no">Keep it</button>`
      : `<button class="bad" data-act="delete" data-name="${esc(l.name)}">Delete</button>`;
    return `<tr>
      <td><div class="name">${esc(l.title ?? l.name)}</div><div class="file">${esc(l.name)}</div></td>
      <td>${esc(modeName(l.mode))}</td>
      <td>${kb(l.bytes ?? 0)}</td>
      <td>${esc(when(l.updated))}</td>
      <td>${pub}</td>
      <td class="acts"><div>
        <button class="primary" data-act="edit" data-name="${esc(l.name)}">Edit</button>
        <button data-act="play" data-name="${esc(l.name)}">Play</button>
        <button data-act="share" data-name="${esc(l.name)}" title="Play it with friends before it's published">Host for friends</button>
        <button data-act="publish" data-name="${esc(l.name)}">${l.published ? "Publish again" : "Publish"}</button>
        ${l.published ? `<button data-act="unpublish" data-name="${esc(l.name)}">Unpublish</button>` : ""}
        <button data-act="rename" data-name="${esc(l.name)}">Rename</button>
        <button data-act="revoke" data-name="${esc(l.name)}" title="End this level's private links (editor, check, play) and close pages open on them">End links</button>
        ${del}
      </div></td>
    </tr>`;
  }).join("");
}

// Links from the relay carry its own site address; here, keep this site (a local copy too).
// Only a page of the game on the relay's, the sign-in site's or this page's origin is
// followed (config.js gamePage): anything else is refused with a message.
const here = (href) => gamePage(href, new URL("../", import.meta.url), linkOrigins(API));

async function act(name, l, el) {
  try {
    if (name === "edit" || name === "play") {
      const tab = name === "edit" ? window.open("", "_blank") : null;
      try {
        const links = await me("POST", `/levels/${l}/links`);
        const href = here(name === "edit" ? links.editor : String(links.play).replace("&status", "").replace("&controls=classic", ""));
        if (tab) tab.location.href = href; else location.href = href;
      } catch (e) { tab?.close(); throw e; }
    } else if (name === "share") {
      say("Making a copy for friends…");
      const r = await me("POST", `/levels/${l}/share`);
      if (!/^s-[0-9a-f]{64}-[\w-]{16,64}$/.test(String(r.level))) throw new Error("the server's answer wasn't a level");
      location.href = gameUrl({ level: r.level, host: true });
    } else if (name === "publish") {
      const r = await me("POST", `/levels/${l}/publishing`);
      if (!r.publish_page) { say(r.how ?? "This level can't be published.", true); return; }
      location.href = here(r.publish_page).replace("&status", "").replace("&controls=classic", "");
    } else if (name === "unpublish") {
      await me("POST", `/levels/${l}/unpublish`);
      say("Taken out of Community Levels.");
      await Promise.all([loadMine(), loadCommunity()]);
    } else if (name === "revoke") {
      if (!confirm("End this level's private links? Open editor, check and play pages stop working; editor_url or Edit gives new links.")) return;
      await me("POST", `/levels/${l}/revoke`);
      say("Its links are ended. Edit or editor_url gives new ones.");
    } else if (name === "rename") {
      const cur = mine.find((x) => x.name === l);
      const title = prompt("New name", cur?.title ?? l);
      if (!title) return;
      await me("POST", `/levels/${l}/rename`, { title });
      await loadMine();
    } else if (name === "delete") {
      confirmDelete = l; drawMine();
      document.querySelector('[data-act="delete-no"]')?.focus();
    } else if (name === "delete-no") {
      confirmDelete = null; drawMine();
    } else if (name === "delete-yes") {
      confirmDelete = null;
      await me("POST", `/levels/${l}/delete`);
      say("Deleted.");
      await Promise.all([loadMine(), loadCommunity()]);
    } else if (name === "new") {
      el.disabled = true;
      const tab = window.open("", "_blank");
      try {
        const r = await me("POST", "/levels", { title: $("new-title").value.trim() || "New level", copy_from: $("new-from").value || undefined });
        $("new-title").value = "";
        if (tab) tab.location.href = here(r.links.editor); else location.href = here(r.links.editor);
        await loadMine();
      } catch (e) { tab?.close(); throw e; } finally { el.disabled = false; }
    }
  } catch (e) {
    if (e.status === 401) { say("You were signed out. Sign in again.", true); drawWho(); loadMine(); return; }
    say(e.message, true);
  }
}

// ----- connect your agent -----
function drawAgent() {
  $("url").textContent = MCP;
  $("cc").textContent = `claude mcp add --transport http avara-levels ${MCP}`;
  $("brief").textContent = `Connect to the Avara Next level tools, then build the level I describe at the end.

Connecting: the tools are a remote MCP server with sign-in at
${MCP}
If you're Claude Code, run: claude mcp add --transport http avara-levels ${MCP}
then ask me to type /mcp and sign in. Otherwise add it as a remote (HTTP) MCP server in your own settings, or tell me exactly where I add it. The first time, I sign in with Google and allow you to build levels for me.

Building:
1. Read the resource avara://docs/levels: how levels work and what makes one good to play.
2. Study the official levels coldstorage, gullet, hexfall and fumarole with get_level and find. They are the standard to match.
3. create_level, then build in parts: one batch of edits per area or feature, mirror for symmetry, validate after each part and fix every error.
4. Use list_looks, define_material and define_shader for surfaces, and make_sound for sounds. Shaders are formulas, never code. A level holds at most 2 MB.
5. editor_url gives private links. Open the check page in your browser and keep it open: check_level and playtest (bots) run there. Open the play link to walk the level yourself (keyboard only; the status line says where you are). Fix what's wrong and check again.
6. Tell me what you built, what you checked, and anything you couldn't do. Give me the editor link.
7. Only when I ask: share_level gives a link to play it with my friends before it's published; publish_level gives the publish page. Give it to me: I pick a view, give it a title, one line and the builder name, and press Publish (publishing means I agree to the terms). My first levels wait for a person to review them before they appear in Community Levels.

The level:`;
}
for (const b of document.querySelectorAll("button[data-copy]")) {
  b.addEventListener("click", async () => {
    await navigator.clipboard.writeText($(b.dataset.copy).textContent).catch(() => {});
    b.textContent = "Copied";
    setTimeout(() => { b.textContent = "Copy"; }, 1500);
  });
}

// ----- clicks -----
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const a = el.dataset.act;
  if (a === "sign-in") {
    if ($("agree") && !$("agree").checked) { showTab("mine"); say("Tick the box to agree to the terms and community rules first.", true); $("agree").focus(); return; }
    signIn({ back: `${location.origin}${location.pathname}${location.search}#mine`, devUser: q.get("dev_user") }).catch((err) => say(err.message, true));
    return;
  }
  if (a === "sign-out") { signOut(); drawWho(); loadMine(); return; }
  if (a === "report") { report(el.dataset.id, el); return; }
  act(a, el.dataset.name, el);
});
$("new-title").addEventListener("keydown", (e) => { if (e.key === "Enter") document.querySelector('[data-act="new"]').click(); });

// ----- start -----
try {
  await finishSignIn();
} catch (e) {
  say(e.message, true);
}
drawWho();
drawAgent();
showTab(/^#c-/.test(location.hash) ? "community" : location.hash.slice(1));
loadCommunity();
