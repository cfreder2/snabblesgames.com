// The page's side of lobby rooms and the relay's clock (net.js): a game's key kept and sent,
// Quick Join on this build, and a peer racing past the relay's clock not chased.
import test from "node:test";
import assert from "node:assert/strict";

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
globalThis.sessionStorage = store();
globalThis.localStorage = store();
globalThis.location = new URL("https://example.test/web/look/index.html?level=coldstorage&match=x");
let calls = [];
let answer = {};
globalThis.fetch = async (url, opts = {}) => { calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : undefined }); return { ok: true, status: 200, json: async () => answer }; };
const sockets = [];
globalThis.WebSocket = class {
  constructor(url) { this.url = url; this.readyState = 1; this.sent = []; sockets.push(this); queueMicrotask(() => this.onopen?.()); }
  send(t) { this.sent.push(JSON.parse(t)); }
  close() {}
};
const { lobby, openNet } = await import("../net.js");

test("a game's key from the lobby is kept for the tab and sent back when asking for its room", async () => {
  answer = { room: "alice.1.abcdefghijkl", key: "0123456789abcdef0123456789abcdef" };
  await lobby("/lobby/next", { name: "alice" });
  assert.equal(calls.at(-1).body.key, undefined, "nothing to send the first time");
  assert.ok(calls.at(-1).body.owner, "this browser's host id goes with it");
  answer = { room: "alice.1.abcdefghijkl" };
  await lobby("/lobby/next", { name: "alice" });
  assert.equal(calls.at(-1).body.key, "0123456789abcdef0123456789abcdef");
});

test("Quick Join asks for a match on this page's build", async () => {
  globalThis.avaraSimBuild = "00112233aabbccdd";
  answer = { game: null };
  await lobby("/lobby/quick");
  assert.match(calls.at(-1).url, /\/lobby\/quick\?build=00112233aabbccdd$/);
});

test("the hello carries the game's key (keys: 1); a member keeps the key the room gives", async () => {
  const p = openNet("wss://relay.test/match/alice.1.abcdefghijkl", { build: "b", level: "l" });
  await new Promise((r) => setTimeout(r, 0));
  const ws = sockets.at(-1);
  assert.equal(ws.sent[0].keys, 1);
  assert.equal(ws.sent[0].key, "0123456789abcdef0123456789abcdef");
  const q = openNet("wss://relay.test/match/bob.4.abcdefghijkl", { build: "b", level: "l" });
  await new Promise((r) => setTimeout(r, 0));
  const ws2 = sockets.at(-1);
  assert.equal(ws2.sent[0].key, undefined);
  ws2.onmessage({ data: JSON.stringify({ t: "welcome", id: 7, first: false, build: "b", level: "l", clock: true, v: 2, key: "fedcba9876543210fedcba9876543210" }) });
  await q;
  assert.equal(sessionStorage.getItem("avaraNext.gameKey.bob"), "fedcba9876543210fedcba9876543210");
  ws.onmessage({ data: JSON.stringify({ t: "welcome", id: 3, first: true, clock: true, v: 2 }) });
  await p;
});

test("a peer racing far past the relay's clock isn't chased; one the relay can't vouch for still is", async () => {
  const p = openNet("wss://relay.test/match/plain", { build: "b", level: "l" });
  await new Promise((r) => setTimeout(r, 0));
  sockets.at(-1).onmessage({ data: JSON.stringify({ t: "welcome", id: 1, first: true, clock: true, v: 2 }) });
  const net = await p;
  net.sent = 100;
  // A peer whose inputs are 120 ticks past ours, saying no input delay.
  net.latest.set(2, 220);
  net.theirDelay.set(2, 0);
  assert.ok(net.rate(100) > 1, "without the relay's clock, a page behind everyone runs to catch up");
  net.receive({ t: "ok", k: 100, h: 100, n: 100 });
  assert.equal(net.rate(100), 1, "with it, the racer is ignored");
  // Behind the relay's own clock: catch up with it.
  net.receive({ t: "ok", k: 100, h: 100, n: 140 });
  assert.ok(net.rate(100) > 1);
});
