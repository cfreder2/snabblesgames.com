// Where the page's level lives: avn's own server (this origin: /api/…, /game/…, /assets/…),
// or a community level on its private link (?link=, ?api= when it isn't the deployed relay;
// relay/levels.js), with the page served by the site beside the game (/editor/ next to /web/).
const q = new URLSearchParams(location.search);
const token = q.get("link");
/** The private link's token, or null under avn. */
export const LINK = token && /^[0-9a-f]{64}\.[\w-]{16,64}$/.test(token) ? token : null;
export const HOSTED = !!LINK;
/** The game's web folder (sounds, look/). */
export const GAME_WEB = HOSTED ? new URL("../web/", location.href).href : "/game/web/";
// The game's icon, from wherever the game is (/editor/ beside /web/ on the site, /game/web/ under avn).
document.head.append(Object.assign(document.createElement("link"), { rel: "icon", type: "image/svg+xml", href: `${GAME_WEB}favicon.svg` }));
// The relay: ?api= only when it names an allowed relay (the site's web/config.js), so a
// link can't point this page, and the private link it holds, at another server.
const cfg = HOSTED ? await import(`${GAME_WEB}config.js`) : null;
const API = HOSTED ? cfg.relayFor(q.get("api")) : null;
const BASE = HOSTED ? `${API}/level/${LINK}` : null;
const apiParam = HOSTED && API !== cfg.RELAY ? `&api=${encodeURIComponent(API)}` : "";

/** The game playing this level, with extra query (e.g. "play&god"). */
export const gameUrl = (level, extra = "") => (HOSTED ? `${GAME_WEB}look/?link=${LINK}${apiParam}` : `/game/web/look/?level=${encodeURIComponent(level)}`) + (extra ? `&${extra}` : "");
/** The level's JSON as the game loads it. */
export const levelFileUrl = (level) => (HOSTED ? `${BASE}/level.json` : `/game/levels/${encodeURIComponent(level)}.json`);
/** One of the level's own files ("assets/…"). */
export const assetUrl = (path) => (HOSTED ? `${BASE}/${path}` : `/${path}`);

async function getJson(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `${url}: ${r.status}`);
  return r.json();
}

/** avn's /api/… GETs, answered from the link when hosted. */
export async function apiGet(p) {
  if (!HOSTED) return getJson(p);
  if (p === "/api/schema") return getJson(`${API}/schema`);
  const j = await getJson(BASE);
  if (p === "/api/levels") return { levels: [{ name: j.level, title: j.title }], version: j.version };
  if (p.startsWith("/api/level/")) return j;
  throw new Error(`${p} isn't offered on a link`);
}

/** Runs a level tool: { ok, result } or { ok: false, error }. */
export async function postTool(name, args, author = "person") {
  const r = await fetch(HOSTED ? `${BASE}/tool/${name}` : `/api/tool/${name}`, { method: "POST", headers: { "content-type": "application/json", "x-avn-author": author }, body: JSON.stringify(args) });
  return r.json();
}

/**
 * Hears the level's changes: on(event, data) for hello, change, check, and "down" when the
 * line drops. Hosted, the page also runs check_level's and playtest's jobs (the editor is
 * a check page too) with the game's tools.wasm.
 */
export async function listen(on) {
  if (!HOSTED) {
    const es = new EventSource("/api/events");
    for (const ev of ["hello", "change", "check"]) es.addEventListener(ev, (e) => on(ev, JSON.parse(e.data)));
    es.onerror = () => on("down", null);
    return;
  }
  const link = await import(`${GAME_WEB}levellink.js`);
  const conn = link.connectLevel((event, data) => {
    if (event === "job") link.answerJob(conn, data, (text) => on("job", text));
    else if (event === "closed") on("down", null);
    else if (event !== "open") on(event, data);
  }, { runner: true });
}
