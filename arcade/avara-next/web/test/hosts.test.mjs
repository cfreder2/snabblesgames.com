// Every host the site is served from (tools/hosts.json) builds a copy that agrees with
// itself and with the relay: tools/build-site.mjs writes config.js and every page's CSP
// for that host, and verifySite checks them (the relay, its WebSocket, the other relays,
// whether the copy signs in, no frame-ancestors in a <meta>, _headers only where a host can
// send headers, no links from the server's root). The Pages build is what pages.yml
// deployed before the script; hosts.json agrees with relay/wrangler.jsonc.
// Run: node --test web/test/hosts.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readHosts, resolveHost, buildSite, verifySite, configValue, shippedLevels, onSigninSite } from "../../tools/build-site.mjs";
import { configRelays } from "../../tools/csp.mjs";
import { playOrigin } from "../../relay/guard.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const hosts = readHosts();
const names = Object.keys(hosts.hosts);
let tmp;
const built = {};
before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "avn-hosts-"));
  for (const name of names) built[name] = await buildSite(name, { out: path.join(tmp, name), allowPlaceholders: true, allowMissingWasm: true });
});
after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

/** The built copy's config.js, loaded as a page would, with `location` at `href`. */
async function signinHereAt(name, href) {
  const mod = await import(`${pathToFileURL(path.join(tmp, name, "web/config.js")).href}?${Math.random()}`);
  globalThis.location = new URL(href);
  try { return mod.signinHere(); } finally { delete globalThis.location; }
}

test("every host's build has a config.js and a CSP that agree with tools/hosts.json", () => {
  assert.deepEqual(names.sort(), ["itch", "pages", "signin", "snabbles"]);
  for (const name of names) {
    const { cfg, out } = built[name];
    assert.deepEqual(verifySite(out, cfg), [], name);
    assert.ok(cfg.relays.includes(new URL(cfg.relay).origin), name);
  }
});

test("only the sign-in site signs in; every other copy is play-only, wherever it's served", async () => {
  const signers = names.filter((n) => built[n].cfg.signinHere);
  assert.deepEqual(signers, names.filter((n) => onSigninSite(built[n].cfg.site, hosts.signin_site)));
  assert.equal(signers.length, 1, `one host signs in (${signers})`);
  assert.equal(built.itch.cfg.signinHere, false);
  assert.equal(await signinHereAt("pages", "https://cfreder2.github.io/avara-next/web/levels.html"), hosts.signin_site === "https://cfreder2.github.io/avara-next");
  assert.equal(await signinHereAt("pages", "https://cfreder2.github.io/someone-else/web/levels.html"), false, "another project on the same origin");
  assert.equal(await signinHereAt("itch", "https://html-classic.itch.zone/html/12345/web/levels.html"), false);
  // A play-only copy stays play-only even if it's put up at the sign-in site's address.
  assert.equal(await signinHereAt("itch", `${hosts.signin_site}/web/levels.html`), false);
  assert.equal(await signinHereAt("snabbles", `${hosts.signin_site}/web/levels.html`), built.snabbles.cfg.signinHere);
});

test("frame-ancestors goes in _headers for hosts that send headers, never in a page's <meta>", () => {
  for (const name of names) {
    const { cfg, out } = built[name];
    const h = path.join(out, "_headers");
    assert.equal(fs.existsSync(h), cfg.headersFile, name);
    if (cfg.headersFile) assert.match(fs.readFileSync(h, "utf8"), new RegExp(`frame-ancestors ${cfg.frameAncestors.replace(/[*.]/g, "\\$&")}\n`));
  }
  assert.equal(built.pages.cfg.headersFile, false, "GitHub Pages can't send headers: no _headers file published there");
  assert.equal(built.itch.cfg.headersFile, false, "nor itch");
  assert.match(built.itch.cfg.frameAncestors, /itch\.io/);
});

test("the path: a copy under a path has its 404 page for game links; itch's copy has none and no editor", () => {
  assert.equal(built.pages.cfg.base, "/avara-next/");
  assert.equal(built.snabbles.cfg.base, "/arcade/avara-next/");
  assert.equal(built.itch.cfg.base, null);
  for (const name of ["pages", "snabbles", "signin"]) assert.ok(fs.existsSync(path.join(built[name].out, "404.html")), name);
  assert.ok(!fs.existsSync(path.join(built.itch.out, "404.html")));
  assert.ok(!fs.existsSync(path.join(built.itch.out, "editor")));
  assert.match(fs.readFileSync(path.join(built.itch.out, "index.html"), "utf8"), /url=web\/look\//, "itch opens index.html at the top: it goes to the game");
  const files = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? files(path.join(d, e.name)) : 1), 0);
  assert.ok(files(built.itch.out) < 1000, "itch takes at most 1000 files in an HTML5 zip");
});

test("the Pages build is what pages.yml deployed before: config.js and the CSP's relays unchanged", () => {
  const { cfg, out } = built.pages;
  const repo = fs.readFileSync(path.join(root, "web/config.js"), "utf8");
  const got = fs.readFileSync(path.join(out, "web/config.js"), "utf8");
  assert.equal(got.replace(/^export const SIGNIN_HERE = .*;$/m, ""), repo.replace(/^export const SIGNIN_HERE = .*;$/m, ""));
  assert.equal(configValue(repo, "SIGNIN_HERE"), null, "the repository's config decides by address");
  assert.deepEqual(cfg.relays, [...new Set(configRelays(repo).map((u) => new URL(u).origin))], "the relays csp.mjs used by default");
  for (const id of ["coldstorage", "training1"]) assert.ok(fs.existsSync(path.join(out, "levels", `${id}.json`)));
  assert.ok(fs.existsSync(path.join(out, "editor/shared/materials.js")) && fs.existsSync(path.join(out, "editor/vendor/three")));
  assert.ok(fs.existsSync(path.join(out, "NOTICES.md")));
});

test("the build ships exactly the levels the menu offers", async () => {
  const shipped = await shippedLevels();
  const { LEVELS, ALL_MISSIONS } = await import("../look/catalog.js");
  assert.deepEqual(shipped, [...LEVELS, ...ALL_MISSIONS].filter((id) => fs.existsSync(path.join(root, "levels", `${id}.json`))));
  for (const name of names) assert.deepEqual(fs.readdirSync(path.join(built[name].out, "levels")).filter((f) => f.endsWith(".json")).sort(), shipped.map((id) => `${id}.json`).sort(), name);
});

test("a relay or sign-in site given on the command line (pages.yml's repository variables) goes into config.js and the CSP alike", async () => {
  const out = path.join(tmp, "override");
  const { cfg } = await buildSite("pages", { out, relay: "https://relay.example.com/", signinSite: "https://play.example.com/game", allowMissingWasm: true });
  assert.equal(cfg.relay, "https://relay.example.com");
  assert.equal(cfg.signinHere, false, "pages is play-only once sign-in is elsewhere");
  assert.deepEqual(verifySite(out, cfg), []);
  assert.match(fs.readFileSync(path.join(out, "web/look/index.html"), "utf8"), /connect-src [^;]*wss:\/\/relay\.example\.com/);
  // A copy built for one relay doesn't pass as another's.
  assert.ok(verifySite(out, built.pages.cfg).some((p) => /RELAY|connect-src|stale/.test(p)));
});

test("a placeholder (TBD:) stops a build; addresses must be https", async () => {
  assert.throws(() => resolveHost("signin"), /isn't chosen yet/);
  await assert.rejects(buildSite("signin", { out: path.join(tmp, "nope"), allowMissingWasm: true }), /isn't chosen yet/);
  assert.ok(built.signin.cfg.placeholders.length > 0);
  assert.throws(() => resolveHost("pages", { relay: "http://relay.example.com" }), /https/);
  assert.throws(() => resolveHost("nowhere"), /no host/);
});

test("tools/hosts.json agrees with relay/wrangler.jsonc", () => {
  const w = fs.readFileSync(path.join(root, "relay/wrangler.jsonc"), "utf8");
  const vals = (k) => [...w.matchAll(new RegExp(`"${k}":\\s*"([^"]*)"`, "g"))].map((m) => m[1]);
  const [pub, stagingPub] = vals("PUBLIC_URL"), [site] = vals("SITE_URL"), [play] = vals("PLAY_ORIGINS");
  assert.equal(hosts.relay, pub, "hosts.json relay is the Worker's PUBLIC_URL");
  assert.equal(hosts.staging_relay, stagingPub, "staging_relay is the staging Worker's");
  assert.equal(hosts.signin_site, site, "signin_site is the Worker's SITE_URL: the only site that may sign in");
  for (const name of names) {
    const s = built[name].cfg.site ?? "https://html-classic.itch.zone";
    assert.ok(playOrigin(new URL(s).origin, { SITE_URL: site, PLAY_ORIGINS: play }), `${name}'s origin may play (PLAY_ORIGINS)`);
  }
});
