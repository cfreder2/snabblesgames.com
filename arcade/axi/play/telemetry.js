// Where players die, how long they play, how often they try again.
//
// Rows go to the VECTRENCH Supabase project, into its `axi_*` tables (see
// supabase/001-telemetry.sql). Identity is that project's anonymous sign-in:
// the first time a device plays it silently becomes an auth user, and the
// refresh token in localStorage is the device from then on. No name, no email.
//
// Every call here fails soft and nothing in the game waits on it. A row that
// never arrives costs the analysis one sample; a frame waiting on the network
// would cost the player something they can feel.
//
// Off by default on localhost, so building and testing the game does not fill
// the tables; `?telemetry` turns it on there. `localStorage['axi.offline']='1'`
// turns it off anywhere. A headless browser or a debug start (`?lvl=`, `?x=`)
// is still reported, but flagged `synthetic`, and every summary leaves those
// out -- the same rule vectrench uses, for the same reason: a harness's runs
// are short, fatal and numerous, which would make every stage look brutal.

const NET_URL = 'https://csicwkbfgmjtuharranh.supabase.co';
const NET_KEY = 'sb_publishable_PSvK48E7hZgivrIXhAR0Og_QwN15V4D';   // public by design; RLS guards the data
const IDENT_KEY = 'axi.identity.v1';
const HEARTBEAT_MS = 60000;

function store(k, v) {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch { /* private mode: this session only */ }
  return null;
}

function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
}

/** A short, stable fingerprint of a level's text: which VERSION was played,
 * so "did moving that enemy help?" is a group-by rather than a guess. */
export function levelHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function where() {
  const h = (typeof location !== 'undefined' && location.hostname) || '';
  if (h.endsWith('github.io')) return 'pages';
  if (h.includes('itch')) return 'itch';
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
    this.enabled = store('axi.offline') !== '1' && (this.host !== 'local' || q.has('telemetry'))
      && typeof fetch === 'function';
    this.synth = (typeof navigator !== 'undefined' && navigator.webdriver) ? 'agent'
      : (q.has('lvl') || q.has('x')) ? 'debug' : null;
    this.build = build;
    this.device = device();
    this.id = uuid();
    this.openedAt = Date.now();
    this.play = 0;                   // seconds actually playing: in a stage, unpaused, visible
    this.attempts = 0; this.deaths = 0; this.clears = 0;
    this.furthest = null;
    this.input = 'keys';
    this.lang = 'en';
    this.settings = {};
    this.cur = null;                 // the attempt in progress
    this.perStage = {};              // stage -> { n, lastEnd }
    this.started = null;             // promise: the session row exists
    this.token = null; this.tokenExp = 0; this._minting = null;
    if (!this.enabled || typeof window === 'undefined') return;
    setInterval(() => { if (this.started) this.flush(); }, HEARTBEAT_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.started) this.flush(true);
    });
    // The page going away ends whatever attempt was running: walked out of.
    window.addEventListener('pagehide', () => {
      if (this.cur) this.end('quit', this.cur.last || {}, true);
      if (this.started) this.flush(true);
    });
  }

  // ------------------------------------------------------------- the wire --
  async session() {
    if (this.token && Date.now() / 1000 < this.tokenExp - 60) return this.token;
    if (this._minting) return this._minting;
    this._minting = (async () => {
      let id = null;
      try { id = JSON.parse(store(IDENT_KEY) || 'null'); } catch { /* start fresh */ }
      let r = null;
      if (id?.refresh_token) {
        r = await this.call('/auth/v1/token?grant_type=refresh_token',
                            { refresh_token: id.refresh_token }, false);
        if (r && r.status !== 200) r = null;       // revoked or pruned: be born again
      }
      if (!r) r = await this.call('/auth/v1/signup', {}, false);
      if (!r || r.status !== 200 || !r.data?.access_token) return null;
      this.token = r.data.access_token;
      this.tokenExp = r.data.expires_at || (Date.now() / 1000 + (r.data.expires_in || 3600));
      store(IDENT_KEY, JSON.stringify({ refresh_token: r.data.refresh_token, user_id: r.data.user?.id }));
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
        // On the way out there is no time to sign in; a token we already
        // hold is used, and without one the row is simply not sent.
        const t = keepalive ? this.token : await this.session();
        if (!t) return null;
        headers.Authorization = `Bearer ${t}`;
      }
      const r = await fetch(NET_URL + path, {
        method: 'POST', headers, body: JSON.stringify(body), keepalive,
      });
      let data = null;
      try { data = await r.json(); } catch { /* 204 */ }
      return { status: r.status, data };
    } catch { return null; }
  }

  rpc(name, p, keepalive = false) {
    return this.call(`/rest/v1/rpc/${name}`, { p: { v: 1, ...p } }, true, keepalive);
  }

  // ------------------------------------------------------------ reporting --
  /** The session's totals so far. Sent when the first attempt starts, each
   * minute after, and as the page is hidden. */
  flush(keepalive = false) {
    return this.rpc('axi_record_session', {
      id: this.id, build: this.build, host: this.host, device: this.device,
      input: this.input, lang: this.lang, settings: this.settings,
      wall: Math.round((Date.now() - this.openedAt) / 1000), play: Math.round(this.play),
      attempts: this.attempts, deaths: this.deaths, clears: this.clears,
      furthest: this.furthest, synth: this.synth,
    }, keepalive);
  }

  /** A life begins on a stage: from its start, or from a checkpoint. */
  begin(stage, hash, fromX) {
    if (!this.enabled) return;
    if (this.cur) this.end('quit', this.cur.last || {});
    const s = this.perStage[stage] ||= { n: 0, lastEnd: 0 };
    s.n++;
    this.attempts++;
    if (!this.furthest || stage > this.furthest) this.furthest = stage;
    this.cur = { stage, hash, fromX, n: s.n, at: Date.now(), last: null,
                 since: s.lastEnd ? Math.round((Date.now() - s.lastEnd) / 1000) : null };
    if (!this.started) this.started = this.flush();
  }

  /** How the life ended. `d` carries where she was and what she had. */
  end(outcome, d = {}, keepalive = false) {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    if (outcome === 'died' || outcome === 'gameover') this.deaths++;
    if (outcome === 'cleared') this.clears++;
    this.perStage[c.stage].lastEnd = Date.now();
    const row = {
      session: this.id, stage: c.stage, hash: c.hash, build: this.build, n: c.n,
      outcome, cause: d.cause || null, secs: (Date.now() - c.at) / 1000,
      x: d.x, y: d.y, fromX: c.fromX, lives: d.lives, dew: d.dew, pearls: d.pearls,
      big: d.big, since: c.since, input: this.input, synth: this.synth,
    };
    // The session's totals ride along, so they are current after every life
    // and not only once a minute.
    (this.started || Promise.resolve()).then(() => {
      this.rpc('axi_record_attempt', row, keepalive);
      if (!keepalive) this.flush();
    });
  }

  /** Where she is now, so a page closed mid-attempt still says where. */
  note(d) { if (this.cur) this.cur.last = d; }

  event(kind, stage, data = {}) {
    if (!this.enabled || !this.started) return;
    this.started.then(() => this.rpc('axi_record_event',
      { session: this.id, kind, stage, build: this.build, data, synth: this.synth }));
  }
}
