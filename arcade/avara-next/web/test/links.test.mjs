// Links the relay sends to the levels page (config.js gamePage): only the game's own pages,
// on the relay's, the sign-in site's or the page's own origin, are followed.
import test from "node:test";
import assert from "node:assert/strict";
import { gamePage, linkOrigins, RELAY, SIGNIN_SITE } from "../config.js";

const SITE = new URL("http://localhost:8137/");
const ORIGINS = linkOrigins(RELAY);
const signin = new URL(SIGNIN_SITE);

test("the relay's and the sign-in site's origins are allowed, nothing else by default", () => {
  assert.ok(ORIGINS.includes(new URL(RELAY).origin));
  assert.ok(ORIGINS.includes(signin.origin));
  assert.ok(linkOrigins("http://localhost:8787").includes("http://localhost:8787"), "the relay in use");
  assert.equal(ORIGINS.length, 2, "no page origin in node");
});

test("a game page on an allowed origin is moved onto this site, query kept", () => {
  const editor = `${SIGNIN_SITE}/editor/?link=abc&api=x`;
  assert.equal(gamePage(editor, SITE, ORIGINS), "http://localhost:8137/editor/?link=abc&api=x");
  assert.equal(gamePage(`${SIGNIN_SITE}/web/look/?link=t&publish#v`, SITE, ORIGINS), "http://localhost:8137/web/look/?link=t&publish#v");
  assert.equal(gamePage(`${SIGNIN_SITE}/web/check.html?link=c`, SITE, ORIGINS), "http://localhost:8137/web/check.html?link=c");
  assert.equal(gamePage("http://localhost:8137/editor/?link=l", SITE, [...ORIGINS, "http://localhost:8137"]), "http://localhost:8137/editor/?link=l", "a local relay's own site");
});

test("other schemes, other sites and other paths are refused with a message", () => {
  const refused = (href, why) => assert.throws(() => gamePage(href, SITE, ORIGINS), (e) => e instanceof Error && /wasn't followed/.test(e.message), why);
  refused("javascript:alert(1)//web/look/", "a script");
  refused("data:text/html,<script>alert(1)</script>/web/look/", "data");
  refused("https://evil.example.com/web/look/?link=x", "another site with a game-shaped path");
  refused(`${signin.protocol}//${signin.host}.evil.com/web/look/`, "a look-alike host");
  refused(`${signin.protocol}//user:pw@${signin.host}/web/look/`, "credentials in the link");
  refused(`ftp://${signin.host}/web/look/`, "ftp");
  refused(`${SIGNIN_SITE}/web/../admin/`, "a path that climbs out (normalised away, then not a game page)");
  refused(`${SIGNIN_SITE}/somewhere/else`, "not a page of the game");
  refused("not a url", "not an address");
  refused(undefined, "nothing");
});
