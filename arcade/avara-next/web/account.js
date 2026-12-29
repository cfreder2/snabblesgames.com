// Signing in on the site: the levels page (levels.html) is a client of the relay's own
// sign-in (relay/auth.js), the same Google sign-in agents use for the level tools. Only a
// first name comes back; it isn't shown to anyone else.
//
//   await finishSignIn()          on levels.html: completes a sign-in that came back here
//   signIn()                      goes to Google, and comes back to this page
//   account()                     { name } when signed in, else null
//   await me("GET", "/levels")    the relay's /mcp/me/… API with the token (refreshed as needed)
//   signOut()
//
// The tokens live in localStorage, one set per relay and per site path (localStorage can't
// be scoped by path, so this only keeps two copies of the game apart; a dedicated origin
// for the sign-in site is what keeps other pages out, docs/COMMUNITY.md). The redirect
// address is levels.html with nothing after it, so where to come back to (and which relay)
// is kept in sessionStorage across the trip to Google.
//
// Only the sign-in site (config.js SIGNIN_SITE) and pages on this computer sign in. A copy
// of the game elsewhere (github.io, itch.io, an app build) is play-only: account() is null
// there and signIn() sends people to the sign-in site's levels page. The relay is ?api= only
// when it names an allowed relay (config.js relayFor); on this computer it defaults to a
// local one (wrangler dev on localhost:8787), never the deployed one.
import { RELAY, relayFor, signinHere, signinLevelsPage } from "./config.js";

const PENDING = "avaraNext.signin";
const PAGE = new URL("./levels.html", import.meta.url).href.replace(/[?#].*$/, "");
const q = new URLSearchParams(location.search);
const pending = (() => { try { return JSON.parse(sessionStorage.getItem(PENDING) ?? "null"); } catch { return null; } })();
/** The relay: ?api=, or the one a sign-in in progress went to, or the deployed one. */
export const API = relayFor(q.get("api") ?? pending?.api ?? null, { localDefault: true });
/** This page may sign in (the sign-in site, or this computer). */
export const CAN_SIGN_IN = signinHere();
/** Where to sign in from a play-only copy. */
export const SIGNIN_PAGE = signinLevelsPage();
const KEY = `avaraNext.account:${API}:${new URL("./", import.meta.url).pathname}`;

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const s256 = async (v) => b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))));

const load = () => { if (!CAN_SIGN_IN) return null; try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
const save = (a) => { if (!CAN_SIGN_IN) return; try { a ? localStorage.setItem(KEY, JSON.stringify(a)) : localStorage.removeItem(KEY); } catch { /* private mode */ } };

/** Signed in: { name, admin }; else null. */
export function account() {
  const a = load();
  return a?.refresh || (a?.access && a.expires > Date.now()) ? { name: a.name ?? "", admin: !!a.admin } : null;
}

/** Goes to sign in (Google), coming back to `back` (default: this page as it is). `devUser`: wrangler dev's test sign-in. */
export async function signIn({ back = location.href, devUser = null } = {}) {
  if (!CAN_SIGN_IN) { location.href = SIGNIN_PAGE + "#mine"; return; }
  const r = await fetch(`${API}/site/client?redirect_uri=${encodeURIComponent(PAGE)}`);
  if (!r.ok) throw new Error("couldn't reach the sign-in server");
  const { client_id } = await r.json();
  const verifier = random(32), state = random(16);
  sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state, client_id, back, api: API === RELAY ? null : API }));
  const u = new URL(`${API}/authorize`);
  for (const [k, v] of Object.entries({ response_type: "code", client_id, redirect_uri: PAGE, code_challenge: await s256(verifier), code_challenge_method: "S256", state, scope: "levels" })) u.searchParams.set(k, v);
  if (devUser) u.searchParams.set("dev_user", devUser);
  location.href = u.href;
}

/** On the levels page: if this load is the way back from signing in, finish it. Resolves true if it did. */
export async function finishSignIn() {
  const code = q.get("code"), state = q.get("state");
  if (!code && !q.get("error")) return false;
  if (!CAN_SIGN_IN) return false;
  sessionStorage.removeItem(PENDING);
  const back = pending?.back ?? PAGE;
  if (!pending || state !== pending.state || !code) { history.replaceState(null, "", back); return false; }
  const r = await fetch(`${API}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: PAGE, client_id: pending.client_id, code_verifier: pending.verifier }),
  });
  const t = await r.json().catch(() => ({}));
  history.replaceState(null, "", back);
  if (!t.access_token) throw new Error("signing in didn't finish; try again");
  save({ access: t.access_token, refresh: t.refresh_token ?? null, expires: Date.now() + (t.expires_in ?? 3600) * 1000, client_id: pending.client_id });
  const who = await me("GET", "").catch(() => null);
  if (who) save({ ...load(), name: who.name, admin: who.admin });
  return true;
}

// One renewal at a time in this page; two tabs that renew at once are fine (the relay takes
// the token just replaced once more). Only the relay saying the sign-in is gone (a 400 or
// 401) signs you out: no connection, or the relay failing, keeps it for the next try.
let renewing = null;
function refresh(a) {
  renewing ??= renew(a).finally(() => { renewing = null; });
  return renewing;
}

async function renew(a) {
  if (!a?.refresh) return null;
  const r = await fetch(`${API}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: a.refresh, client_id: a.client_id }),
  }).catch(() => null);
  const t = r?.ok ? await r.json().catch(() => null) : null;
  if (!t?.access_token) {
    const now = load();
    // Another tab renewed it meanwhile: use what it saved.
    if (now?.refresh && now.refresh !== a.refresh) return now;
    if (r && (r.status === 400 || r.status === 401)) { save(null); return null; }
    throw Object.assign(new Error("couldn't reach the server; try again"), { status: 0 });
  }
  const next = { ...a, access: t.access_token, refresh: t.refresh_token ?? a.refresh, expires: Date.now() + (t.expires_in ?? 3600) * 1000 };
  save(next);
  return next;
}

/** Calls /mcp/me<path> on the relay as the signed-in builder. Throws { status: 401 } when signed out. */
export async function me(method, path, body) {
  let a = load();
  if (!a) throw Object.assign(new Error("not signed in"), { status: 401 });
  if (!(a.expires > Date.now() + 60_000)) a = await refresh(a);
  if (!a) throw Object.assign(new Error("signed out"), { status: 401 });
  const go = (tok) => fetch(`${API}/mcp/me${path}`, { method, headers: { Authorization: `Bearer ${tok}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  let r = await go(a.access).catch(() => null);
  if (!r) throw Object.assign(new Error("couldn't reach the server; try again"), { status: 0 });
  if (r.status === 401) {
    a = await refresh(a);
    if (!a) throw Object.assign(new Error("signed out"), { status: 401 });
    r = await go(a.access).catch(() => null);
    if (!r) throw Object.assign(new Error("couldn't reach the server; try again"), { status: 0 });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error ?? `the server said ${r.status}`), { status: r.status });
  return j;
}

export function signOut() { save(null); }
