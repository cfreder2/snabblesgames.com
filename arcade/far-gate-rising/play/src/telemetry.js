/*
 * How many play, how long, how far they get, where they stop, what they choose.
 *
 * Rows go to the VECTRENCH Supabase project, into its `fargate_*` tables (see
 * supabase/001-telemetry.sql), posted with the project's publishable key. The database
 * lets that key insert and nothing else. Identity is a random id this page makes up and
 * keeps in localStorage: no account, no name, nothing read from the device, and nothing
 * from the save beyond progress numbers (hull, galaxy, game clock, the order of magnitude
 * of the purse).
 *
 * Every call here fails soft and nothing in the game waits on it. A row that never
 * arrives costs the analysis one sample; a frame waiting on the network would cost the
 * player something they can feel. main.js drives it: `start` once, `frame` after each
 * `step()` and before the renderer empties `S.fx`. The sim never imports it.
 *
 * Nothing is sent, and no id is made, when no person should be counted:
 *   - localhost, 127.0.0.1, a LAN address or a file: URL (building and testing);
 *   - a browser driven by automation (`navigator.webdriver`);
 *   - a page where anything reached for the test hook `window.__ev` (no player ever does;
 *     every harness does). Sending stops the moment it is touched;
 *   - `?play` (the harness's way past the title) or `?notelemetry` in the URL;
 *   - the player turned it off (`setEnabled(false)`, kept in `ev-idle-telemetry-1`).
 *
 * Rows wait in a small queue and go out in batches: one POST per table, at most once a
 * minute, and once more with `keepalive` as the tab is hidden or the page goes away. A
 * failure backs off (doubling, to five minutes) and after six the session gives up; a
 * refusal (the tables are not there, the key is wrong) stops it after two. A session sends
 * at most 200 events (20 in any minute), 5 errors and 300 snapshots.
 */

const NET_URL = 'https://csicwkbfgmjtuharranh.supabase.co';
const NET_KEY = 'sb_publishable_PSvK48E7hZgivrIXhAR0Og_QwN15V4D';   // public by design; RLS guards the data
const TID_KEY = 'ev-idle-tid-1';          // { id, n, last, life }: the install, its visits, last seen, seconds in view
const PREF_KEY = 'ev-idle-telemetry-1';   // '0' = the player turned it off

const FLUSH_MS = 60000;         // the queue goes out this often at most
const BUILD_WAIT_MS = 4000;     // how long the first rows wait for version.txt
const FIRST_BEAT_MS = 30000;    // the first progress snapshot 30 s in, sent at once, so a short visit still records its playtime...
const BEAT_MS = 180000;         // ...then one every three minutes in view...
const BEAT_LATE_MS = 600000;    // ...every ten after the first hour
const MAX_EVENTS = 200, MAX_PER_MIN = 20, MAX_ERRORS = 5, MAX_BEATS = 300, MAX_QUEUE = 80, BATCH = 40;
const RETRY_MS = 15000, RETRY_MAX_MS = 300000, GIVE_UP = 6;
const ATTEND_MS = 60000;        // "at the screen": a key, click or wheel inside the last minute
// the player's hand: what the UI calls on `act` and the captain never does (he refits escorts through
// act.upgradeEscort himself, so that one cannot be told apart and is left out)
const HAND = ['buyOutfit', 'buyShip', 'buyRefit', 'fitBay', 'upgradeBay', 'hire', 'flagship', 'haggle', 'buyLegacy', 'answerHail'];

function uuid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
}
const int = (v, hi = 2147483647) => Math.max(0, Math.min(hi, Math.round(+v || 0)));
const word = (v, n = 24) => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, n);
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

/** Where the page is served from: pages | itch | other, or null where nobody is counted. */
function where(loc) {
  const h = (loc && loc.hostname) || '', p = (loc && loc.protocol) || '';
  if (p !== 'http:' && p !== 'https:') return null;
  if (!h || h === 'localhost' || h === '0.0.0.0' || h === '[::1]' || h.endsWith('.local') || h.endsWith('.localhost')
    || /^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)) return null;
  if (h.endsWith('github.io')) return 'pages';
  if (h.includes('itch')) return 'itch';
  return 'other';
}

function device(nav) {
  if (!nav || typeof matchMedia !== 'function' || typeof screen === 'undefined') return 'desktop';
  const touchOnly = nav.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches;
  if (!touchOnly) return 'desktop';
  return Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
}

/** An error as one short line with no addresses in it: "TypeError: x is not a function @ ui.js:120". */
function errorLine(e, at) {
  let msg = e && e.message != null ? `${e.name && !String(e.message).startsWith(e.name) ? e.name + ': ' : ''}${e.message}` : String(e);
  const strip = (s) => String(s).replace(/(?:https?|file|blob):\/\/[^\s)'"]*\/([^\s)'"/?#]+)[^\s)'"]*/g, '$1').replace(/\s+/g, ' ');
  if (!at && e && e.stack) { const m = String(e.stack).split('\n').find((l) => /:\d+:\d+/.test(l)); if (m) at = m.replace(/^\s*at\s+/, ''); }
  return { msg: strip(msg).slice(0, 200), at: at ? strip(at).slice(0, 80) : '' };
}

/** The browser's wire: one POST of rows to one table. Resolves to the HTTP status, 0 if it never arrived. */
function wire(table, rows, keepalive) {
  const url = `${NET_URL}/rest/v1/${table}`, body = JSON.stringify(rows);
  const beacon = () => {      // the page is going and fetch would not take it: the key rides in the address instead
    try { return navigator.sendBeacon(`${url}?apikey=${NET_KEY}`, new Blob([body], { type: 'application/json' })) ? 201 : 0; } catch (e) { return 0; }
  };
  try {
    return fetch(url, {
      method: 'POST', keepalive: !!keepalive, credentials: 'omit', cache: 'no-store',
      headers: { apikey: NET_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body,
    }).then((r) => r.status, () => (keepalive ? beacon() : 0));
  } catch (e) { return Promise.resolve(keepalive ? beacon() : 0); }
}

/** What the module asks of the page. A test passes its own, with its own transport and clock. */
function browserEnv() {
  const has = typeof window !== 'undefined' && typeof document !== 'undefined';
  return {
    loc: has ? location : null,
    nav: typeof navigator !== 'undefined' ? navigator : null,
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode: this session only */ } },
    body: (cls) => has && document.body.classList.contains(cls),
    hidden: () => has && document.hidden,
    listen(target, type, fn) { if (has) (target === 'document' ? document : window).addEventListener(type, fn, { passive: true, capture: true }); },
    // version.txt beside the page: "#run sha date", written by the publish workflow. A 404 is no build.
    build: () => fetch('version.txt', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => ''),
  };
}

export function createTelemetry({ transport = wire, now = () => Date.now(), env = browserEnv() } = {}) {
  let pref = env.get(PREF_KEY) !== '0';
  let hooked = false;        // something reached for window.__ev
  let dead = false;          // gave up for this session (the wire kept failing, or this module threw)
  let st = null;             // the session, once started
  let ctx = null;            // { S, act, audio, hadSave, offline } from main.js
  const host = where(env.loc);
  const flagged = /[?&](play|notelemetry)\b/.test((env.loc && env.loc.search) || '');

  /** Why nothing is being sent, or '' when it is. */
  const why = () => (!pref ? 'off' : !host ? 'local' : env.nav && env.nav.webdriver ? 'webdriver' : flagged ? 'url' : hooked ? 'hook' : dead ? 'dead' : '');
  const live = () => !!st && !why();

  // ------------------------------------------------------------------ queue --
  function push(table, row) {
    if (st.queue.length >= MAX_QUEUE) {     // full: the oldest event gives way; the session row never does
      const i = st.queue.findIndex((q) => q.table === 'fargate_events');
      if (i < 0) { inc(st.T, 'dropped'); return; }
      st.queue.splice(i, 1); inc(st.T, 'dropped');
    }
    st.queue.push({ table, row });
  }

  function flush(keepalive = false) {
    if (!live() || !st.queue.length) return;
    const t = now(), q = st;      // the session these rows belong to: it may be closed before the answer comes
    if (!keepalive && (q.busy || t < q.holdUntil)) return;
    q.lastFlush = t;
    const batch = q.queue.splice(0, BATCH), groups = new Map();
    for (const b of batch) { if (!groups.has(b.table)) groups.set(b.table, []); groups.get(b.table).push(b.row); }
    q.busy = true;
    const sends = [...groups].map(([table, rows]) => {
      let p; try { p = Promise.resolve(transport(table, rows, keepalive)); } catch (e) { p = Promise.resolve(0); }
      return p.then((s) => ({ table, rows, s: +s || 0 }), () => ({ table, rows, s: 0 }));
    });
    Promise.all(sends).then((res) => {
      q.busy = false;
      let again = false, refused = false;
      for (const r of res) {
        if ((r.s >= 200 && r.s < 300) || r.s === 409) continue;            // there (409: it already was)
        if (r.s >= 400 && r.s < 500 && r.s !== 408 && r.s !== 429) { refused = true; continue; }   // refused: sending it again will not help
        again = true;
        if (!keepalive) q.queue.unshift(...r.rows.map((row) => ({ table: r.table, row })));
      }
      if (q.queue.length > MAX_QUEUE) q.queue.length = MAX_QUEUE;
      if (refused) { if (++q.refused >= 2) dead = true; }
      if (again) { q.fails++; q.holdUntil = now() + Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** q.fails); if (q.fails >= GIVE_UP) dead = true; }
      else if (!refused) q.fails = 0;
      if (dead) q.queue.length = 0;
    }).catch(() => { q.busy = false; });
  }

  // ------------------------------------------------------------------- rows --
  const lifeSecs = () => int(st.rec.life + st.active);
  const hullOf = (S) => word(S.ship && S.ship.type);
  const rankOf = (S, type) => { try { return int(ctx.act.hullRank(type || S.ship.type), 99); } catch (e) { return 0; } };
  const charted = (S) => { const s = S.gal.systems; let n = 0; for (const x of s) if (x.visited) n++; return s.length ? Math.floor((100 * n) / s.length) : 0; };

  function event(kind, data = {}, isError = false) {
    if (!live()) return;
    const t = now(), S = ctx.S;
    if (isError) { if (st.errors >= MAX_ERRORS) return; st.errors++; }      // errors have their own small budget
    else {
      while (st.minute.length && t - st.minute[0] > 60000) st.minute.shift();
      if (st.events >= MAX_EVENTS || st.minute.length >= MAX_PER_MIN) { inc(st.T, 'dropped'); return; }
      st.events++; st.minute.push(t);
    }
    push('fargate_events', {
      session_id: st.id, install_id: st.rec.id, kind,
      game_secs: int(S.t), sess_secs: int(st.active), life_secs: lifeSecs(),
      gal_index: int(S.galIndex, 999), hull: hullOf(S), build: st.build, data,
    });
  }

  /** Where the session has got to, with its running totals. */
  function snapshot(reason) {
    if (!live() || st.beats >= MAX_BEATS) return;
    const S = ctx.S, T = st.T, t = now(), a = ctx.audio && ctx.audio.set;
    st.beats++; st.lastBeat = t;
    const r1 = (v) => Math.round(v);
    const tally = {
      ...T.n,                                              // counts: fights, won, lost, fled, serious, beaten, deaths, buys, hails, ...
      attended: r1(T.attended), title: r1(T.title), helm_secs: r1(T.helm), cinema_secs: r1(T.cinema), docked_secs: r1(T.docked),
      spd: Object.fromEntries(Object.entries(T.spd).map(([k, v]) => [k, r1(v)])),   // seconds at each speed; 0 = paused
      hand: T.hand,                                        // purchases made by the player, by kind
      kills: int(S.stats.kills - st.s0.kills), jobs: int(S.stats.jobs - st.s0.jobs), jumps: int(S.stats.jumps - st.s0.jumps),
      auto: Object.keys(S.auto || {}).filter((k) => S.auto[k]).join(','),
      muted: !!(a && a.muted), silent: !!(a && (a.muted || (!a.music && !a.sfx))),
      fleet: (S.fleet || []).length,
    };
    if (T.dropped) tally.dropped = T.dropped;
    push('fargate_progress', {
      session_id: st.id, install_id: st.rec.id, reason,
      wall_secs: int((t - st.opened) / 1000, 2592000), active_secs: int(st.active, 2592000),
      game_secs: int(S.t), gal_index: int(S.galIndex, 999), hull: hullOf(S), hull_rank: rankOf(S),
      credits_mag: int(Math.floor(Math.log10(Math.max(1, S.credits || 0))), 99),
      ord: word(S.policy, 12), nerve: word(S.nerve || 'steady', 12),
      speed: S.paused ? 0 : int(S.speed, 64), visible: !env.hidden(),
      charted: int(charted(S), 100), story_act: int(S.story && S.story.act, 99), stars: int(S.stars),
      tally, build: st.build,
    });
    keepRecord();
  }

  function keepRecord() {
    env.set(TID_KEY, JSON.stringify({ id: st.rec.id, n: st.rec.n, last: now(), life: lifeSecs() }));
  }

  // ---------------------------------------------------------------- session --
  function watch(S) {
    return {
      hull: S.ship.type, rank: rankOf(S), policy: S.policy, nerve: S.nerve || 'steady', gal: S.galIndex, stars: S.stars,
      act: S.story ? S.story.act : 0, landings: S.landings, discovered: S.stats.discovered, charted: charted(S),
      manual: !!S.manual, cinema: false, rift: null, riftAt: 0,
    };
  }

  function open() {
    if (st || !ctx || why()) return;
    const S = ctx.S, t = now();
    let rec = null;
    try { rec = JSON.parse(env.get(TID_KEY) || 'null'); } catch (e) { /* start fresh */ }
    const back = !!(rec && typeof rec.id === 'string' && rec.id.length === 36);
    rec = back ? { id: rec.id, n: int(rec.n, 100000) + 1, last: +rec.last || 0, life: int(rec.life) } : { id: uuid(), n: 1, last: 0, life: 0 };
    st = {
      id: uuid(), rec, opened: t, active: 0, lastFrame: t, lastInput: 0, lastBeat: t, lastFlush: 0, holdUntil: t + BUILD_WAIT_MS,
      build: '', queue: [], busy: false, fails: 0, refused: 0, events: 0, errors: 0, beats: 0, minute: [], seen: new Set(),
      begun: false, faults: 0, prev: watch(S), fromHand: null, s0: { kills: S.stats.kills, jobs: S.stats.jobs, jumps: S.stats.jumps },
      T: { n: {}, hand: {}, spd: {}, attended: 0, title: 0, helm: 0, cinema: 0, docked: 0, dropped: 0 },
    };
    const off = ctx.offline;
    const row = {
      id: st.id, install_id: rec.id, build: '', host, device: device(env.nav),
      returning: back, visit_no: rec.n, had_save: !!ctx.hadSave,
      away_secs: back && rec.last ? int((t - rec.last) / 1000) : null,
      offline_secs: off ? int(off.away) : 0,
      game_secs: int(S.t), gal_index: int(S.galIndex, 999), hull: hullOf(S),
    };
    st.queue.push({ table: 'fargate_sessions', row });
    keepRecord();
    // the build stamp: the first rows wait a few seconds for it, and go without it if it never comes
    Promise.resolve().then(() => env.build()).then((txt) => {
      if (!st) return;
      st.build = String(txt || '').trim().split('\n')[0].replace(/[^\w#.:+ -]/g, '').slice(0, 48);
      row.build = st.build; for (const q of st.queue) if ('build' in q.row) q.row.build = st.build;
      st.holdUntil = Math.min(st.holdUntil, now());
    }).catch(() => {});
  }

  function close() { if (st) st.queue.length = 0; st = null; }

  // ------------------------------------------------------------------ frame --
  function frame(S) {
    const t = now(), T = st.T, p = st.prev;
    let dt = (t - st.lastFrame) / 1000; st.lastFrame = t;
    if (!(dt > 0) || dt > 2) dt = 0;                       // a gap is a hidden or sleeping tab, not play
    st.active += dt;
    if (t - st.lastInput < ATTEND_MS) T.attended += dt;
    const onTitle = env.body('title'), cinema = env.body('cinema');
    if (onTitle) T.title += dt;
    else if (!st.begun) { st.begun = true; event('begin', { title_secs: Math.round(T.title), fresh: !ctx.hadSave }); flush(); }   // entering the game is counted at once
    inc(T.spd, S.paused ? 0 : S.speed || 1, dt);
    if (S.manual) T.helm += dt;
    if (cinema) T.cinema += dt;
    if (S.mode === 'docked') T.docked += dt;

    // what the sim announced this frame (read, never emptied: the renderer does that)
    let died = false, prize = false;
    for (const f of S.fx) {
      switch (f.type) {
        case 'purchase': inc(T.n, 'buys'); if (f.what === 'bay' || f.what === 'baylevel') inc(T.n, 'bay_buys'); break;
        case 'hailEnd':
          // who answered is not taken from f.byPlayer: the sim also sets it when the captain's own guns
          // answer a demand. The player's answers are counted where they are made (act.answerHail).
          inc(T.n, 'hails'); if (f.kind === 'prize') prize = true;
          break;
        case 'decisionEnd':
          inc(T.n, f.byPlayer ? 'decisions_player' : 'decisions_captain');
          event('decision', { kind: word(f.kind), opt: word(f.opt), by: f.byPlayer ? 'player' : 'captain' });
          break;
        case 'haggle': inc(T.n, 'haggle_offers'); break;
        case 'fightEnd': inc(T.n, 'fights'); inc(T.n, word(f.result) || 'drawn'); if (f.closest < 0.7) inc(T.n, 'serious'); break;
        case 'skirmishEnd': inc(T.n, 'skirmishes'); break;
        case 'beaten': inc(T.n, 'beaten'); break;
        case 'death': died = true; inc(T.n, 'deaths'); event('death', { lost: word(f.lost), pod: !!f.pod }); break;
        case 'rating': event('rating', { name: String(f.name || '').slice(0, 24) }); break;
        case 'docked': inc(T.n, 'docks'); break;
        default:
      }
    }

    // what changed since the last frame
    if (S.galIndex !== p.gal) {
      event('rift_cross', { gal: int(S.galIndex), stars: int(S.stars), gained: int(S.stars - p.stars), from_hull: word(p.hull), from_rank: p.rank });
      st.prev = { ...watch(S), manual: p.manual, cinema: p.cinema };
      return;
    }
    if (S.ship.type !== p.hull) {
      const rank = rankOf(S);
      event('hull', {
        hull: hullOf(S), rank, from: word(p.hull), up: rank > p.rank,
        by: died ? 'loss' : prize ? 'prize' : st.fromHand ? 'player' : 'captain',
        game_min: Math.round(S.t / 60), real_min: Math.round(lifeSecs() / 60),
      });
      p.hull = S.ship.type; p.rank = rank;
    }
    st.fromHand = null;
    if (S.policy !== p.policy) { event('order', { from: word(p.policy), to: word(S.policy) }); p.policy = S.policy; }
    if ((S.nerve || 'steady') !== p.nerve) { event('nerve', { from: word(p.nerve), to: word(S.nerve) }); p.nerve = S.nerve || 'steady'; }
    if (!!S.manual !== p.manual) { p.manual = !!S.manual; if (p.manual) { inc(T.n, 'helm_takes'); once('helm', {}); } }
    if (cinema !== p.cinema) { p.cinema = cinema; if (cinema) { inc(T.n, 'cinema_on'); once('cinema', {}); } }
    if (S.story && S.story.act !== p.act) {
      if (S.story.act > p.act) event('story', { act: int(S.story.act), done: !!S.story.done });
      p.act = S.story.act;
    }
    if (S.landings !== p.landings) {
      if (p.landings <= 1 && S.landings === 2 && S.galIndex === 0 && !S.stats.galaxies) event('first_dock', { game_min: Math.round(S.t / 60) });
      p.landings = S.landings;
    }
    if (S.stats.discovered !== p.discovered) {
      p.discovered = S.stats.discovered;
      const c = charted(S);
      for (const mark of [25, 50, 75, 100]) if (p.charted < mark && c >= mark) event('charted', { pct: mark, game_min: Math.round(S.t / 60) });
      p.charted = c;
    }
    if (t - p.riftAt > 3000) {                             // the Rift opening is a state, not an event: asked every few seconds
      p.riftAt = t;
      let open = false; try { open = !!ctx.act.canAscend(S); } catch (e) { /* not this build */ }
      if (p.rift === false && open) event('rift_open', { by: S.story && S.story.done ? 'story' : 'chart', charted: charted(S), rank: rankOf(S), game_min: Math.round(S.t / 60) });
      p.rift = open;
    }

    if (t - st.lastBeat >= (!st.beats ? FIRST_BEAT_MS : t - st.opened > 3600000 ? BEAT_LATE_MS : BEAT_MS)) { snapshot('beat'); if (st.beats === 1) flush(); }
    if (st.queue.length && t - st.lastFlush >= FLUSH_MS) flush();
  }

  /** An event sent once a session at most. */
  function once(kind, data) { if (st.seen.has(kind)) return; st.seen.add(kind); event(kind, data); }

  /** The player's hand: wrap the calls only the UI makes, so a purchase can be told from the captain's. */
  function hand(act) {
    for (const name of HAND) {
      const fn = act[name];
      if (typeof fn !== 'function' || fn.__tel) continue;
      const wrapped = function (...args) {
        const hail = name === 'answerHail' && args[0] && args[0].hail ? args[0].hail.kind : null;
        const out = fn.apply(this, args);
        try {
          if (live() && out !== false && out != null) {
            if (name === 'haggle') event('haggle', { how: word(args[1] || 'press'), won: out > 0, lost: out < 0 });
            else if (name === 'answerHail') { if (out) { inc(st.T.n, 'hails_player'); event('hail', { kind: word(hail), opt: word(args[1]) }); } }
            else if (name === 'buyLegacy') event('legacy', { id: word(args[1]), lv: int(ctx.S.legacy && ctx.S.legacy[args[1]], 99) });
            else if (out) { inc(st.T.hand, name); if (name === 'buyShip' || name === 'flagship') st.fromHand = name; }
          }
        } catch (e) { /* never into the game */ }
        return out;
      };
      wrapped.__tel = true;
      act[name] = wrapped;
    }
  }

  function leave(reason) {
    if (!live()) return;
    try {
      if (!(reason === 'end' && now() - st.lastBeat < 1500 && !st.queue.length)) snapshot(reason);   // hidden then closed: say it once
      flush(true);
    } catch (e) { /* going anyway */ }
  }

  let bound = false;
  function bind() {
    if (bound) return; bound = true;
    env.listen('document', 'visibilitychange', () => { if (env.hidden()) leave('hide'); else if (st) st.lastFrame = now(); });
    env.listen('window', 'pagehide', () => leave('end'));
    const input = () => { if (st) st.lastInput = now(); };
    for (const type of ['pointerdown', 'keydown', 'wheel']) env.listen('window', type, input);
    env.listen('window', 'error', (ev) => (ev && (ev.error || ev.message)) && api.error('error', (ev && ev.error) || (ev && ev.message) || 'error', ev && ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : ''));
    env.listen('window', 'unhandledrejection', (ev) => api.error('rejection', ev && ev.reason));
  }

  const api = {
    /** The player's choice (the toggle). True until they turn it off. */
    get enabled() { return pref; },
    /** Rows are really being sent from this page. */
    get active() { return live(); },
    /** '' while sending; otherwise off | local | webdriver | url | hook | dead. */
    get why() { return why(); },
    setEnabled(on) {
      pref = !!on;
      env.set(PREF_KEY, pref ? '1' : '0');
      try { if (!pref) close(); else if (ctx) { open(); if (st) bind(); } } catch (e) { /* never into the game */ }
      return pref;
    },
    /** Two plain sentences for Help or settings. */
    describe() {
      return 'Far Gate Rising sends anonymous play statistics to its developer: how long a session lasts, how far the ship has come, '
        + 'the orders and choices made, and any error the game hits. It never sends a name, the save or anything that identifies you, '
        + 'and turning this off stops it at once.';
    },
    /** Once, when the game exists: start(S, { act, audio, hadSave, offline }). */
    start(S, o = {}) {
      try {
        ctx = { S, act: o.act || {}, audio: o.audio || null, hadSave: !!o.hadSave, offline: o.offline || null };
        if (o.act) hand(o.act);
        open(); if (st) bind();
      } catch (e) { dead = true; }
    },
    /** Every frame, after step() and before anything empties S.fx. */
    frame(S) {
      if (!st || !live()) return;
      try { ctx.S = S; frame(S); } catch (e) { if (++st.faults > 3) dead = true; }
    },
    /** An error worth knowing about: where ('render', 'ui', 'error', 'rejection') and the thing thrown. */
    error(where_, e, at = '') {
      try {
        if (!live()) return;
        const line = errorLine(e, at), key = `${where_}|${line.msg}`;
        if (st.seen.has(key)) return; st.seen.add(key);
        event('error', { where: word(where_, 12), ...line }, true);
      } catch (x) { /* never into the game */ }
    },
    /** Something reached for the test hook: no person did that. Nothing more is sent from this page. */
    harness() { if (!hooked) { hooked = true; close(); } },
    /** Send what is waiting now (tests). */
    flush(keepalive) { try { flush(keepalive); } catch (e) { /* never into the game */ } },
  };
  return api;
}

export const telemetry = createTelemetry();
