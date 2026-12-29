// Where the game is, and where signing in works. The game is played from several hosts
// (the Snabbles Games site under /arcade/avara-next/, GitHub Pages, itch.io's frame, the
// desktop and app shells), each from its own path, so every page finds the others by
// relative address. Signing in (the levels page, the level editor) only works on the
// sites the relay lets sign in (relay/auth.js sitePageAllowed): from anywhere else those
// links open the sign-in site in a new window.

import { SIGNIN_SITE, signinHere } from "./config.js";

/** The sign-in site, with a trailing slash. config.js is the one place it is set (the site's
 *  build, tools/build-site.mjs, writes it for each host from tools/hosts.json). */
export const SIGN_IN_SITE = SIGNIN_SITE.replace(/\/?$/, "/");

/** Whether this page can sign in where it is: on the sign-in site's origin and under its
 *  path, or on this computer (config.js signinHere). */
export const canSignInHere = () => signinHere();

/** A page under web/ (`levels.html`): here when signing in works here, else on the sign-in site. */
export function sitePage(path) {
  return canSignInHere() ? new URL(path, import.meta.url).href : new URL(`web/${path}`, SIGN_IN_SITE).href;
}

/** Whether the game is inside another page's frame (itch.io). */
export const framed = () => { try { return globalThis.top !== globalThis.self; } catch { return true; } };
