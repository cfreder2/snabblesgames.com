// Friends: set aside for now (the owner took them out of scope), kept here whole so they're
// easy to bring back. Nothing imports this file.
//
// What it was: Esc in a match had Players (the scoreboard, with Add friend on each line;
// Esc while the scores key was held opened it). Anyone asked said yes after 2.5-8.5 s, with
// a note in the corner ("Juniper accepted your friend request."), so a bot you friended was
// a friend. The main menu's Friends listed them, each with what they were doing ("In a
// match on Forts" or "In the menus", from their key and the clock in 4-minute spells) and
// Join, which hot-dropped you into their match with them in it.
//
// How it worked: a call sign and a personality come from the seed and the seat (lineup.js),
// so a friend is kept with the lineup that brings them back (the level, seed, bots, skill
// and seat where you met them); that lineup on most other levels brings the same bot, and
// the worker checked which ones. Their match was their lineup on one of those levels,
// started on the clock, played up to now by the games worker, and made ready to join so
// that the bot giving its seat up wasn't them.
//
// To bring it back:
//  - games.js: createFriends({ ask: (msg) => ask(pool()[0], msg), handOver, levels: POOL }),
//    and let the worker's "where" answers resolve as "ready" ones do;
//  - games-worker.js: friendMessages({ build, advance, ready, scheduledRun, tickAt, HZ })
//    and pass it the "friend" and "where" messages;
//  - menu.js: the Friends button and page (one list, Join on each line), Players in the
//    Esc menu (players() from main.js: [{ name, team, score, you, persona, home }]), the
//    toast on each yes; main.js: players() from the match, home = { level, seed, bots,
//    skill } plus the seat, and scoresHeld() for Esc with the scores held.

/** A number in [0, 1) from integers (as games-worker.js's). */
function mix(...xs) {
  let h = 0x9e3779b9;
  for (const x of xs) {
    h = Math.imul(h ^ (x >>> 0), 0x85ebca6b); h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  }
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}
const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h >>> 0; };
const FRIENDS = "avaraNext.friends";
const load = () => { try { const d = JSON.parse(localStorage.getItem(FRIENDS) ?? "{}"); return { list: d.list ?? [], asked: d.asked ?? [] }; } catch { return { list: [], asked: [] }; } };

/** Who a player is, to Friends: their call sign and personality. */
export const friendKey = (p) => `${p.name}#${hash(p.persona ?? "").toString(36)}`;

/**
 * The friends list (main thread). ask(msg): a promise of the games worker's answer;
 * handOver(hot): a match for main.js from a worker's ready one; levels: where games are.
 * A player to ask: { name, persona, home: { level, seed, bots, skill, slot } }, levelName.
 * A friend: { id, name, persona, home, levels: [{ id, name }] (where they play), since }.
 * onChange(f) hears every change; onAccept(f) each yes.
 */
export function createFriends({ ask, handOver, levels }) {
  let data = load();
  const listeners = { change: [], accept: [] };
  const save = () => { try { localStorage.setItem(FRIENDS, JSON.stringify(data)); } catch { /* private mode */ } };
  const emit = (k, f) => { for (const g of listeners[k]) g(f); };
  function accept(id) {
    const a = data.asked.find((x) => x.id === id);
    if (!a) return;
    data.asked = data.asked.filter((x) => x !== a);
    const f = { id: a.id, name: a.name, persona: a.persona, home: a.home, levels: [{ id: a.home.level, name: a.levelName ?? a.home.level }], since: Date.now() };
    if (!data.list.some((x) => x.id === id)) data.list.push(f);
    save(); emit("change"); emit("accept", f);
    // Where else they play: the levels where their lineup brings them back.
    ask({ t: "where", friend: f, levels }).then((d) => {
      const g = data.list.find((x) => x.id === f.id);
      if (g) { g.levels = d.levels; save(); emit("change"); }
    }, () => {});
  }
  // A request answered while the page was away is answered now.
  const schedule = (a) => setTimeout(() => accept(a.id), Math.max(0, a.acceptAt - Date.now()));
  setTimeout(() => data.asked.forEach(schedule), 1500);
  const friends = {
    list: () => data.list.slice(),
    /** "friend", "asked" or null. */
    status(p) { const id = friendKey(p); return data.list.some((f) => f.id === id) ? "friend" : data.asked.some((a) => a.id === id) ? "asked" : null; },
    ask(p, levelName) {
      if (friends.status(p) || !p.home) return;
      const a = { id: friendKey(p), name: p.name, persona: p.persona, home: p.home, levelName, acceptAt: Date.now() + 2500 + Math.random() * 6000 };
      data.asked.push(a); save(); emit("change"); schedule(a);
    },
    /** Where `f` is now: null in the menus, else { level, name, startMs } (their match). */
    where(f, t = Date.now()) {
      const h = hash(f.id), b = Math.floor(t / 240000);
      if (!f.levels.length || mix(h, b, 1) < 0.3) return null;
      const lv = f.levels[Math.floor(mix(h, b, 2) * f.levels.length)];
      return { level: lv.id, name: lv.name, startMs: b * 240000 - (8 + 30 * mix(h, b, 3)) * 1000 };
    },
    /** A promise of a match: `f`'s, under way, with them in it. */
    async join(f) {
      const w = friends.where(f);
      if (!w) throw new Error("not in a match");
      const d = await ask({ t: "friend", spec: { ...f.home, level: w.level, startMs: w.startMs, id: `f.${f.id}`, name: f.name } });
      return handOver(d.hot);
    },
    onChange: (g) => listeners.change.push(g),
    onAccept: (g) => listeners.accept.push(g),
  };
  return friends;
}

/**
 * The worker's side (games-worker.js's own functions passed in): an onmessage helper for
 * { t: "friend", id, spec } (the friend's match ready to join, the friend not the one who
 * goes) and { t: "where", id, friend, levels } (the levels where their lineup brings them
 * back). Returns true when it took the message.
 */
export function friendMessages({ build, advance, ready, scheduledRun, HZ }) {
  /** Who gives their seat up if you join from `hot`: the next "left" in 35 s, or -1. */
  async function leaver(spec, hot) {
    const probe = await build(spec);
    probe.m.restore(hot.snap);
    const slot = probe.m.join({ peer: 1, name: "-", hull: 0 });
    let who = -1;
    for (let k = 0; k < 35 * HZ && who < 0; k++) {
      probe.m.step(1);
      const ev = probe.m.events();
      for (let e = 0; e < ev.length; e += 6) if (ev[e] === 19 && ev[e + 2] === 0 && ev[e + 1] !== slot) { who = ev[e + 1]; break; }
    }
    probe.m.drop();
    return who;
  }
  return async (d) => {
    if (d.t === "friend") {
      const run = await scheduledRun(d.spec), slot = d.spec.slot;
      // The friend must be there, as themselves, and stay when you come.
      let hot = null;
      if (run && run.m.player(slot).seated && run.m.playerName(slot) === d.spec.name) {
        for (let n = 0; n < 12 && !run.ended; n++) {
          const h = await ready(run);
          if (!h) break;
          if ((await leaver(run.spec, { ...h, snap: h.snap.slice() })) !== slot) { hot = h; break; }
          advance(run, run.m.tick + 40);
        }
      }
      run?.m.drop();
      postMessage(hot ? { t: "ready", id: d.id, hot } : { t: "fail", id: d.id }, hot ? [hot.snap.buffer] : []);
      return true;
    }
    if (d.t === "where") {
      // For whoever took the empty seat 0, the first seconds of play decide who they are:
      // check each level 6 s in.
      const f = d.friend, out = [];
      for (const level of d.levels) {
        try {
          const run = await build({ ...f.home, level });
          advance(run, 6 * HZ);
          if (run.m.player(f.home.slot).seated && run.m.playerName(f.home.slot) === f.name && run.m.playerPersona(f.home.slot) === f.persona) out.push({ id: level, name: run.m.levelName });
          run.m.drop();
        } catch { /* a level that won't load */ }
      }
      postMessage({ t: "where", id: d.id, levels: out });
      return true;
    }
    return false;
  };
}
