// Where the site's pages talk to, in one place. Moving the game to another address is
// config only (docs/COMMUNITY.md "Where it runs"): the site's build for each host
// (tools/build-site.mjs, from tools/hosts.json) rewrites RELAY, SIGNIN_SITE, OTHER_RELAYS
// and SIGNIN_HERE below; set the Worker's PUBLIC_URL, SITE_URL, SIGNIN_ORIGINS, PLAY_ORIGINS
// to match.

/** The relay Worker: matches, the lobby, Community Levels, sign-in and the level tools. */
export const RELAY = "https://avara-next-relay.avara-next-relay.workers.dev";

/**
 * The sign-in site: the one place the levels page, the editor and publishing run signed
 * in, and where sign-in tokens are kept (the relay's SITE_URL). Copies of the game
 * elsewhere (github.io, itch.io, app builds) play, and send people here to sign in.
 */
export const SIGNIN_SITE = "https://cfreder2.github.io/avara-next";

/** Other relays a page may be pointed at with ?api= (a staging Worker), exactly. */
export const OTHER_RELAYS = [];

/**
 * Does this copy of the site sign in? The build sets it per host: true on the sign-in site
 * (which also has to be at SIGNIN_SITE's address), false on a play-only copy (itch.io, the
 * main site once sign-in has its own subdomain). null, in the repository: decide by address.
 */
export const SIGNIN_HERE = false;

/**
 * Where the start screen's way back goes, on a host that has a home around the game: {
 * url, label } (snabblesgames.com: the arcade), or null (itch.io and GitHub Pages have
 * their own page around it; the desktop app has Quit). The build sets it per host.
 */
export const HOME = {"url":"https://snabblesgames.com/arcade","label":"Back to the arcade"};

/** A relay on this computer (wrangler dev's default port). */
export const LOCAL_RELAY = "http://localhost:8787";

const LOCAL = /^(localhost|127\.0\.0\.1)$/;
const here = () => (typeof location === "undefined" ? null : location);

/** This page is served from this computer (the dev server). */
export const onLocalhost = () => LOCAL.test(here()?.hostname ?? "");

/**
 * The relay for this page: ?api= when it names an allowed relay (the deployed one, a
 * staging one, or, on a page served from this computer, a relay on this computer), else
 * the deployed one. Any other ?api= is ignored: a page never talks to a server it was
 * handed in a link.
 */
export function relayFor(raw = new URLSearchParams(here()?.search ?? "").get("api"), { localDefault = false } = {}) {
  if (raw) {
    try {
      const u = new URL(raw);
      if (u.origin === new URL(RELAY).origin || OTHER_RELAYS.includes(u.origin)) return u.origin;
      if (onLocalhost() && u.protocol === "http:" && LOCAL.test(u.hostname)) return u.origin;
    } catch { /* not an address */ }
  }
  return localDefault && onLocalhost() ? LOCAL_RELAY : RELAY;
}

/**
 * May this page sign in and keep tokens? Only on the sign-in site (its origin and under its
 * path), or on this computer. A copy of the game anywhere else is play-only, and so is a
 * copy built play-only (SIGNIN_HERE false), wherever it is served.
 */
export function signinHere() {
  const loc = here();
  if (!loc || SIGNIN_HERE === false) return false;
  if (onLocalhost()) return true;
  try {
    const s = new URL(SIGNIN_SITE);
    return loc.origin === s.origin && loc.pathname.startsWith(s.pathname.replace(/\/?$/, "/"));
  } catch { return false; }
}

/** The sign-in site's levels page, for play-only copies to send people to. */
export const signinLevelsPage = () => `${SIGNIN_SITE.replace(/\/+$/, "")}/web/levels.html`;

/** Origins a link the relay sends may point at: the relay's, the sign-in site's, and this page's own. */
export function linkOrigins(api = RELAY) {
  const out = new Set();
  for (const a of [api, RELAY, SIGNIN_SITE, here()?.origin]) {
    try { if (a) out.add(new URL(a).origin); } catch { /* not an address */ }
  }
  return [...out];
}

const NOT_A_PAGE = "the server sent a link that isn't a page of the game; it wasn't followed";

/**
 * A page of the game from a link the relay sent (`href`), moved onto this site (`site`: the
 * folder that holds web/ and editor/), so a local copy stays local. Only http(s) links on one
 * of `origins` (linkOrigins) to the game's own pages are followed; anything else throws.
 */
export function gamePage(href, site, origins = linkOrigins()) {
  let u;
  try { u = new URL(String(href)); } catch { throw new Error(NOT_A_PAGE); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(NOT_A_PAGE);
  if (u.username || u.password || !origins.includes(u.origin)) throw new Error("the server sent a link to another site; it wasn't followed");
  const i = u.pathname.indexOf("/web/"), j = u.pathname.indexOf("/editor/");
  const rest = i >= 0 ? u.pathname.slice(i + 1) : j >= 0 ? u.pathname.slice(j + 1) : null;
  if (!rest || !/^(web\/(look\/|check\.html|levels\.html)|editor\/)/.test(rest) || /(^|\/)\.\.?(\/|$)/.test(rest)) throw new Error(NOT_A_PAGE);
  return new URL(rest + u.search + u.hash, site).href;
}
