/*
 * Who plays, where they die, how far they get, how often they try again.
 *
 * Rows go to the VECTRENCH Supabase project, into its `mantis_*` tables (see
 * supabase/001-telemetry.sql). Identity is that project's anonymous sign-in: the first
 * time a device plays it silently becomes an auth user, and the refresh token in
 * localStorage is the device from then on. No name, no email.
 *
 * Every call here fails soft and nothing in the game waits on it. A row that never
 * arrives costs the analysis one sample; a frame waiting on the network would cost the
 * player something they can feel.
 *
 * Off by default on localhost, so building and testing the game does not fill the
 * tables; `?telemetry` turns it on there. `localStorage['mantis.offline']='1'` turns it
 * off anywhere. A run that no person is playing is still reported, but flagged
 * `synthetic`, and every summary leaves those out: a harness's runs are short, fatal and
 * numerous, which would make every level look brutal. Three tells: a browser driven by
 * automation (`navigator.webdriver`), a page where anything reached for the test handle
 * `window.__mantis` (no player ever does; every harness and press tool does), and a
 * `?debug` or `?test` start.
 */

const NET_URL = 'https://csicwkbfgmjtuharranh.supabase.co';
const NET_KEY = 'sb_publishable_PSvK48E7hZgivrIXhAR0Og_QwN15V4D';   // public by design; RLS guards the data
const IDENT_KEY = 'mantis.identity.v1';
const HEARTBEAT_MS = 60000;

function store(k, v) {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch (e) { /* private mode: this session only */ }
  return null;
}

function uuid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
}

/** A short, stable fingerprint of a built level: which VERSION was played, so "did
 * moving that plant help?" is a group-by rather than a guess. Levels are built from
 * fixed seeds, so the same code always gives the same world and the same hash. */
export function levelHash(w) {
  const r = v => Math.round(v || 0);
  const text = JSON.stringify([
    w.bounds, w.spawn, w.killY, w.gravity || 1, w.liquid || '',
    w.checkpoints.map(c => r(c.x)),
    w.plants.map(p => `${p.kind}:${r(p.x)}:${r(p.y)}:${p.nodes ? p.nodes.length : 0}`),
    w.bugs.map(b => `${b.type}:${r(b.x)}:${r(b.y)}`),
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function where() {
  const h = (typeof location !== 'undefined' && location.hostname) || '';
  if (typeof location !== 'undefined' && location.protocol === 'mantis:') return 'desktop';   // desktop/
  if (h.endsWith('github.io')) return 'pages';
  if (h.includes('itch')) return 'itch';
  if (/(^|\.)snabblesgames\.com$/.test(h)) return 'snabbles';   // the open beta, all twenty levels
  if (h === 'localhost' || h === '127.0.0.1' || h === '') return 'local';
  return 'other';
}

function device() {
  if (typeof navigator === 'undefined') return 'desktop';
  const touchOnly = navigator.maxTouchPoints > 0 &&
    typeof matchMedia === 'function' && !matchMedia('(any-pointer: fine)').matches;
  if (!touchOnly) return 'desktop';
  return Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
}

export class Telemetry {
  constructor({ build = '' } = {}) {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    this.host = where();
    this.enabled = store('mantis.offline') !== '1' && (this.host !== 'local' || q.has('telemetry'))
      && typeof fetch === 'function' && typeof window !== 'undefined';
    this.debugStart = q.has('debug') || q.has('test');
    this.handleTouched = false;      // set by main.js when anything reads window.__mantis
    this.build = build;
    this.device = device();
    this.id = uuid();
    this.openedAt = Date.now();
    this.play = 0;                   // seconds actually playing: in a level, unpaused, not finished
    this.attempts = 0; this.deaths = 0; this.finishes = 0;
    this.furthest = null;
    this.input = 'keys';
    this.settings = {};
    this.cur = null;                 // the life in progress
    this.perLevel = {};              // level -> { n, lastEnd }
    this.started = null;             // promise: the session row exists
    this.token = null; this.tokenExp = 0; this._minting = null;
    if (!this.enabled) return;
    setInterval(() => { if (this.started) this.flush(); }, HEARTBEAT_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.started) this.flush(true);
    });
    // The page going away ends whatever life was running: walked out of.
    window.addEventListener('pagehide', () => {
      if (this.cur) this.end('quit', this.cur.last || {}, true);
      if (this.started) this.flush(true);
    });
  }

  /** Why no person should be counted for this, or null. Asked at send time, because the
   * test handle can be reached for after the page has loaded. */
  get synth() {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return 'agent';
    if (this.handleTouched) return 'agent';
    if (this.debugStart) return 'debug';
    return null;
  }

  // ------------------------------------------------------------- the wire --
  async session() {
    if (this.token && Date.now() / 1000 < this.tokenExp - 60) return this.token;
    if (this._minting) return this._minting;
    this._minting = (async () => {
      let id = null;
      try { id = JSON.parse(store(IDENT_KEY) || 'null'); } catch (e) { /* start fresh */ }
      let r = null;
      if (id && id.refresh_token) {
        r = await this.call('/auth/v1/token?grant_type=refresh_token', { refresh_token: id.refresh_token }, false);
        if (r && r.status !== 200) r = null;       // revoked or pruned: be born again
      }
      if (!r) r = await this.call('/auth/v1/signup', {}, false);
      if (!r || r.status !== 200 || !r.data || !r.data.access_token) return null;
      this.token = r.data.access_token;
      this.tokenExp = r.data.expires_at || (Date.now() / 1000 + (r.data.expires_in || 3600));
      store(IDENT_KEY, JSON.stringify({ refresh_token: r.data.refresh_token, user_id: r.data.user && r.data.user.id }));
      return this.token;
    })();
    const t = await this._minting;
    this._minting = null;
    return t;
  }

  async call(path, body, auth = true, keepalive = false) {
    if (!this.enabled) return null;
    try {
      const headers = { apikey: NET_KEY, 'Content-Type': 'application/json' };
      if (auth) {
        // On the way out there is no time to sign in; a token we already hold is used,
        // and without one the row is simply not sent.
        const t = keepalive ? this.token : await this.session();
        if (!t) return null;
        headers.Authorization = `Bearer ${t}`;
      }
      const r = await fetch(NET_URL + path, { method: 'POST', headers, body: JSON.stringify(body), keepalive });
      let data = null;
      try { data = await r.json(); } catch (e) { /* 204 */ }
      return { status: r.status, data };
    } catch (e) { return null; }
  }

  rpc(name, p, keepalive = false) {
    return this.call(`/rest/v1/rpc/${name}`, { p: { v: 1, ...p } }, true, keepalive);
  }

  // ------------------------------------------------------------ reporting --
  /** The session's totals so far. Sent when the first life starts, each minute after,
   * after every life, and as the page is hidden. */
  flush(keepalive = false) {
    return this.rpc('mantis_record_session', {
      id: this.id, build: this.build, host: this.host, device: this.device,
      input: this.input, settings: this.settings,
      wall: Math.round((Date.now() - this.openedAt) / 1000), play: Math.round(this.play),
      attempts: this.attempts, deaths: this.deaths, finishes: this.finishes,
      furthest: this.furthest, synth: this.synth,
    }, keepalive);
  }

  /** A life begins in a level: from its start, or from a checkpoint. */
  begin(d) {
    if (!this.enabled) return;
    if (this.cur) this.end('quit', this.cur.last || {});
    const s = this.perLevel[d.level] || (this.perLevel[d.level] = { n: 0, lastEnd: 0 });
    s.n++;
    this.attempts++;
    if (!this.furthest || d.level > this.furthest) this.furthest = d.level;
    this.cur = {
      ...d, n: s.n, at: Date.now(), last: null, chain: 0,
      since: s.lastEnd ? Math.round((Date.now() - s.lastEnd) / 1000) : null,
    };
    if (!this.started) this.started = this.flush();
  }

  /** A strike landed; `combo` is the chain it made. */
  chain(combo) { if (this.cur && combo > this.cur.chain) this.cur.chain = combo; }

  /** Where the mantis is now, so a page closed mid-life still says where. */
  note(d) { if (this.cur) this.cur.last = d; }

  /** How the life ended. `d` carries where the mantis was and what it had. */
  end(outcome, d = {}, keepalive = false) {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    if (outcome === 'died') this.deaths++;
    if (outcome === 'finished') this.finishes++;
    this.perLevel[c.level].lastEnd = Date.now();
    const row = {
      session: this.id, level: c.level, levelId: c.levelId, hash: c.hash, build: this.build, n: c.n,
      outcome, cause: d.cause || null, secs: Math.round((Date.now() - c.at) / 100) / 10,
      x: d.x, y: d.y, progress: d.progress, fromX: c.fromX, fromProgress: c.fromProgress,
      checkpoint: c.checkpoint, kills: d.kills != null && c.kills0 != null ? d.kills - c.kills0 : null,
      chain: c.chain, runSecs: d.runSecs, bestChain: d.bestChain, since: c.since,
      input: this.input, synth: this.synth,
    };
    // The session's totals ride along, so they are current after every life and not
    // only once a minute.
    (this.started || Promise.resolve()).then(() => {
      this.rpc('mantis_record_attempt', row, keepalive);
      if (!keepalive) this.flush();
    });
  }

  event(kind, level, data = {}) {
    if (!this.enabled || !this.started) return;
    this.started.then(() => this.rpc('mantis_record_event',
      { session: this.id, kind, level, build: this.build, data, synth: this.synth }));
  }
}
