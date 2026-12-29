// The property inspector: every field of the selected thing (or the level's settings)
// from the schema, with defaults shown, signal fields marked send/listen, colour pickers,
// material and shader pickers with their parameters, and lists for paths and boxes. The
// level's own materials and shaders are edited on the level's page, where every sound can
// be heard.
import { resolveMaterial } from "./shared/materials.js";
import { checkShader } from "./shared/shaderexpr.js";
import { assetUrl, GAME_WEB, postTool } from "./where.js";

// Sound previews: the game's sounds from the checkout, the level's files from levels/assets.
let audio = null;
const buffers = new Map();
/** Plays a WAV (or any audio file) given as bytes: the sound maker's preview. */
export async function playBytes(buf) {
  audio ??= new AudioContext();
  if (audio.state !== "running") await audio.resume();
  const src = audio.createBufferSource();
  src.buffer = await audio.decodeAudioData(buf);
  const g = audio.createGain(); g.gain.value = 0.6;
  src.connect(g).connect(audio.destination);
  src.start();
  window.__avnPlayed = (window.__avnPlayed ?? 0) + 1;
}
export async function playSound(ref) {
  const r = typeof ref === "string" ? { sound: ref, rate: 1, volume: 1 } : ref;
  if (!r?.sound) return;
  audio ??= new AudioContext();
  if (audio.state !== "running") await audio.resume();
  const own = r.sound.startsWith("assets/");
  const url = own ? assetUrl(r.sound) : `${GAME_WEB}sounds/${(window.__avnSounds?.[r.sound]?.file) ?? r.sound}`;
  if (own) buffers.delete(url); // a made sound may have changed
  if (!buffers.has(url)) buffers.set(url, fetch(url).then((x) => { if (!x.ok) throw new Error(`no ${r.sound}`); return x.arrayBuffer(); }).then((b) => audio.decodeAudioData(b)));
  const src = audio.createBufferSource();
  src.buffer = await buffers.get(url);
  src.playbackRate.value = r.rate ?? 1;
  const g = audio.createGain(); g.gain.value = 0.6 * (r.volume ?? 1);
  src.connect(g).connect(audio.destination);
  src.start();
  window.__avnPlayed = (window.__avnPlayed ?? 0) + 1;
}
const soundLabel = (r) => (typeof r === "string" ? r : r?.sound ? `${r.sound}${r.rate && r.rate !== 1 ? ` ×${r.rate}` : ""}` : "—");
import { esc, safeColor } from "./esc.js";
const r3 = (v) => Math.round(v * 1000) / 1000;

export class Inspector {
  constructor(el, api) {
    this.el = el;
    this.api = api;
    this.schema = null;
    el.addEventListener("change", (e) => this.#onChange(e));
    el.addEventListener("click", (e) => this.#onClick(e));
    el.addEventListener("input", (e) => this.#onInput(e));
    el.addEventListener("toggle", (e) => { const d = e.target; if (d.dataset?.lookOpen) { this.openLooks ??= new Set(); d.open ? this.openLooks.add(d.dataset.lookOpen) : this.openLooks.delete(d.dataset.lookOpen); } }, true);
  }

  /** As a formula is typed, check it here (the same checker the server and game use). */
  #onInput(e) {
    const t = e.target;
    if (t.type === "range") { const num = t.parentElement.querySelector('input[type="number"]'); if (num) num.value = t.value; t.classList.remove("unset"); return; }
    if (t.dataset.t !== "formula") return;
    const name = t.dataset.name, def = structuredClone(this.api.state.lv.shaders?.[name] ?? {});
    const v = t.value.trim();
    if (v) def[t.dataset.out] = v; else delete def[t.dataset.out];
    const errs = checkShader(def);
    t.classList.toggle("bad", errs.length > 0);
    const out = this.el.querySelector(`[data-err="${CSS.escape(name)}"]`);
    if (out) out.textContent = errs.join("; ");
  }
  setSchema(s) { this.schema = s; }

  show(ids, { keepFocus = false } = {}) {
    if (!this.schema || !this.api.state.lv) return;
    const focused = keepFocus ? document.activeElement : null;
    if (focused && this.el.contains(focused) && focused.matches("input, textarea, select")) return; // don't yank a field from under the cursor
    this.ids = ids;
    if (!ids.length) this.#level();
    else if (ids.length > 1) this.#many(ids);
    else {
      const f = this.api.state.find(ids[0]);
      if (!f) { this.el.innerHTML = `<p class="dim">${esc(ids[0])} is gone.</p>`; return; }
      this.#thing(ids[0], f);
    }
    this.#showTrace();
  }

  /** A signal's trace stays open under its field when the same things are shown again. */
  #showTrace() {
    const tr = this.traced;
    if (!tr || tr.ids !== JSON.stringify(this.ids)) return;
    const row = this.el.querySelector(`[data-trace="${CSS.escape(tr.signal)}"]`)?.closest(".field");
    if (row && !row.nextElementSibling?.classList.contains("trace")) row.insertAdjacentHTML("afterend", tr.html);
  }

  specFor(kind, t) {
    const s = this.schema;
    if (kind === "solid" || kind === "box") return { doc: s.solid.doc, fields: s.solid.fields };
    if (kind === "prop") return { doc: s.prop.doc, fields: s.prop.fields };
    return s.objects[t.type];
  }

  #thing(id, { kind, t, parent }) {
    const spec = this.specFor(kind, t);
    const type = kind === "object" ? t.type : kind;
    let h = `<div class="head"><h3>${esc(type)}</h3><span class="id">${esc(id)}</span>${parent ? `<span class="dim">box of <a href="#" data-sel="${esc(parent.id)}">${esc(parent.name ?? parent.id)}</a></span>` : ""}</div>`;
    h += `<p class="doc">${esc(spec?.doc ?? "")}</p>`;
    h += `<div class="actions"><button data-do="frame">Frame</button><button data-do="dup">Duplicate</button><button data-do="rot90">Turn 90°</button><button data-do="del">Delete</button>${type === "mover" ? `<button data-do="addbox">Add box</button>` : ""}${t.prop ? `<button data-sel="${esc(t.prop)}">Select its prop</button>` : ""}</div>`;
    if (kind !== "box" && t.x !== undefined) h += this.#repeat([id]);
    for (const [k, f] of Object.entries(spec?.fields ?? {})) {
      if (f.readonly) continue;
      if (kind === "box" && k === "prop") continue;
      h += this.#field(k, f, t[k], `t:${id}:${k}`);
    }
    // Fields the schema doesn't know: show them so typos are visible.
    const extra = Object.keys(t).filter((k) => !["id", "type"].includes(k) && !(k in (spec?.fields ?? {})));
    if (extra.length) h += `<h4>Not read by the game</h4>` + extra.map((k) => this.#field(k, { t: "json", doc: "unknown field: the simulation ignores it (a typo?)" }, t[k], `t:${id}:${k}`)).join("");
    this.el.innerHTML = h;
  }

  #many(ids) {
    const items = ids.map((id) => ({ id, ...this.api.state.find(id) })).filter((x) => x.t);
    if (!items.length) { this.el.innerHTML = `<p class="dim">Loading ${ids.length} things…</p>`; return; }
    const types = [...new Set(items.map((x) => (x.kind === "object" ? x.t.type : x.kind)))];
    let h = `<div class="head"><h3>${items.length} things</h3><span class="dim">${esc(types.join(", "))}</span></div>`;
    h += `<div class="actions"><button data-do="frame">Frame</button><button data-do="dup">Duplicate</button><button data-do="rot90">Turn 90°</button><button data-do="del">Delete</button></div>`;
    h += `<h4>Mirror a copy</h4><div class="actions"><button data-do="mirror-x">across x</button><button data-do="mirror-z">across z</button><button data-do="mirror-point">round the centre</button></div>`;
    h += this.#repeat(ids);
    // Fields every selected type has, edited together.
    const specs = items.map((x) => this.specFor(x.kind, x.t)?.fields ?? {});
    const common = Object.keys(specs[0]).filter((k) => !["x", "z", "y", "id"].includes(k) && specs.every((s) => k in s) && !specs[0][k].readonly);
    if (common.length) {
      h += `<h4>Set on all</h4>`;
      for (const k of common) {
        const vals = items.map((x) => JSON.stringify(x.t[k]));
        const same = vals.every((v) => v === vals[0]);
        h += this.#field(k, specs[0][k], same ? items[0].t[k] : undefined, `m:${k}`, same ? "" : "(differ)");
      }
    }
    this.el.innerHTML = h;
  }

  /** Copies along a line or round a point (the array tool). */
  #repeat(ids) {
    const items = ids.map((id) => this.api.state.find(id)?.t).filter(Boolean);
    const w = Math.max(...items.map((t) => t.w ?? 4)), xs = items.map((t) => t.x ?? 0), zs = items.map((t) => t.z ?? 0);
    const step = r3(Math.max(2, w + 1));
    return `<details class="sub repeat"><summary>Repeat</summary>
      <div class="row"><label class="inline">copies <input type="number" id="rp-count" value="4" min="1" max="200" step="1"></label></div>
      <div class="row">each moved <input type="number" id="rp-dx" step="any" value="${step}" title="x"><input type="number" id="rp-dy" step="any" value="0" title="y"><input type="number" id="rp-dz" step="any" value="0" title="z"><button data-do="array-line">Along a line</button></div>
      <div class="row">round x <input type="number" id="rp-ax" step="any" value="${r3((Math.min(...xs) + Math.max(...xs)) / 2 + 10)}"> z <input type="number" id="rp-az" step="any" value="${r3((Math.min(...zs) + Math.max(...zs)) / 2)}"></div>
      <div class="row">every <input type="number" id="rp-angle" step="any" placeholder="even" title="degrees between copies; empty shares 360 evenly">° <button data-do="array-circle">Round the point</button></div></details>`;
  }

  /** A sound: one of the game's (recordings) or a file, with its pitch and a ▶. */
  #soundRef(name, v, key, placeholder = "default", doc = "") {
    const r = typeof v === "string" ? { sound: v } : v ?? {};
    const game = window.__avnSounds ?? {}, files = (window.__avnSoundFiles ?? []).map((f) => f.sound);
    const known = r.sound && !(r.sound in game) && !files.includes(r.sound);
    const opt = (n, label = n) => `<option value="${esc(n)}"${r.sound === n ? " selected" : ""}>${esc(label)}</option>`;
    const play = r.sound ? r : typeof placeholder === "object" ? placeholder : null;
    const ph = typeof placeholder === "object" ? `${soundLabel(placeholder)} (default)` : placeholder;
    return `<div class="field"><label title="${esc(`${name}${doc ? `: ${doc}` : ""}`)}">${esc(name)}</label><div class="ctl snd">
      <select data-k="${esc(key)}" data-t="snd" data-p="sound"><option value="">${esc(ph)}</option>${known ? opt(r.sound) : ""}<optgroup label="the game's (recordings)">${Object.keys(game).map((n) => opt(n)).join("")}</optgroup>${files.length ? `<optgroup label="files">${files.map((f) => opt(f, f.replace(/^assets\//, ""))).join("")}</optgroup>` : ""}</select>
      <input type="number" data-k="${esc(key)}" data-t="snd" data-p="rate" step="0.05" min="0.25" max="4" value="${esc(r.rate ?? "")}" placeholder="×1" title="pitch and speed (×)">
      ${play ? `<button class="play" data-play='${esc(JSON.stringify(play))}'>▶</button>` : ""}${v !== undefined ? `<button class="x" data-clear="${esc(key)}" title="Back to the default">×</button>` : ""}</div></div>`;
  }

  #level() {
    const lv = this.api.state.lv;
    const s = this.schema;
    let h = `<div class="head"><h3>Level</h3><span class="id">${esc(this.api.state.level)}</span></div><p class="doc">Nothing selected: the level's own settings. Click a thing to edit it.</p>`;
    const sub = (name, spec, val) => `<details class="sub"${val ? " open" : ""}><summary>${name}${val ? "" : ' <span class="dim">(not set)</span>'}</summary>${Object.entries(spec).map(([k, f]) => this.#field(k, f, val?.[k], `l:${name}.${k}`)).join("")}${val ? `<button data-do="clear-${name}">Remove ${name}</button>` : ""}</details>`;
    for (const [k, f] of Object.entries(s.level)) {
      if (["mission", "game", "set", "lights", "lamps", "ambience", "sounds", "arena", "route", "materials", "shaders"].includes(k)) continue;
      h += this.#field(k, f, lv[k], `l:${k}`);
    }
    h += `<h4>Rules</h4>` + sub("game", s.game, lv.game) + sub("mission", s.mission, lv.mission) + sub("set", s.set, lv.set);
    // Lights.
    const L = lv.lights ?? {};
    h += `<h4>Lights</h4><details class="sub"${lv.lights ? " open" : ""}><summary>ambient and directional ${lv.lights ? "" : '<span class="dim">(Avara defaults)</span>'}</summary>`;
    h += this.#field("ambient i", { t: "num", def: 0.4 }, L.ambient?.i, `lights:ambient:i`) + this.#field("ambient c", { t: "color", def: "#ffffff" }, L.ambient?.c, `lights:ambient:c`);
    (L.dir ?? []).forEach((d, i) => {
      h += `<div class="sub"><b>light ${i + 1}</b> <button class="x" data-do="dir-del" data-i="${i}">×</button>` + ["i", "a", "b", "c", "spin"].map((k) => this.#field(k, s.light[k], d[k], `lights:dir.${i}:${k}`)).join("") + `</div>`;
    });
    if ((L.dir ?? []).length < 4) h += `<button data-do="dir-add">Add a light</button>`;
    h += `</details>`;
    h += `<details class="sub"><summary>lamps (${(lv.lamps ?? []).length})</summary>`;
    (lv.lamps ?? []).forEach((l, i) => { h += `<div class="sub"><b>lamp ${i + 1}</b> <button class="x" data-do="lamp-del" data-i="${i}">×</button>` + Object.entries(s.lamp).map(([k, f]) => this.#field(k, f, l[k], `lamps:${i}:${k}`)).join("") + `</div>`; });
    h += `<button data-do="lamp-add">Add a lamp</button></details>`;
    h += this.#looks(lv);
    h += `<h4>Sound</h4><details class="sub"><summary>ambience (${(lv.ambience ?? []).length}), placed sounds (${(lv.sounds ?? []).length})</summary>` + this.#field("ambience", { t: "json" }, lv.ambience, "l:ambience") + this.#field("sounds", { t: "json" }, lv.sounds, "l:sounds") + `</details>`;
    h += `<h4>Bots and bounds</h4>` + this.#field("route", { t: "path", doc: s.level.route.doc }, lv.route, "l:route") + this.#field("arena", { t: "json", doc: s.level.arena.doc }, lv.arena, "l:arena");
    this.el.innerHTML = h;
  }

  /** One field's row. `key` says where the value goes: t:id:field, m:field, l:path, lights:…, lamps:… */
  #field(name, f, v, key, placeholder = "") {
    const role = f.role ? ` ${f.role}` : "";
    const cls = `field${f.ext ? " ext" : ""}`;
    const lab = `<label class="${role.trim()}${f.req ? " req" : ""}" title="${esc(`${name}: ${f.doc ?? f.t}${f.unit ? ` (${f.unit})` : ""}${f.def !== undefined ? ` · default ${JSON.stringify(f.def)}` : ""}`)}">${esc(name)}</label>`;
    const def = f.def !== undefined ? JSON.stringify(f.def) : "";
    const ph = esc(placeholder || (def ? `default ${def}` : ""));
    const unit = f.unit ? `<span class="unit">${esc(f.unit)}</span>` : "";
    const clear = v !== undefined ? `<button class="x" data-clear="${esc(key)}" title="Remove (back to default)">×</button>` : "";
    let ctl;
    switch (f.t) {
      case "num": case "int":
        ctl = `<input type="number" data-k="${esc(key)}" data-t="${f.t}" step="${f.t === "int" ? 1 : "any"}" value="${esc(v ?? "")}" placeholder="${ph}">${unit}`; break;
      case "bool":
        ctl = `<select data-k="${esc(key)}" data-t="bool"><option value="">${def ? `default ${def}` : "—"}</option><option value="true"${v === true ? " selected" : ""}>true</option><option value="false"${v === false ? " selected" : ""}>false</option></select>`; break;
      case "enum":
        ctl = `<select data-k="${esc(key)}" data-t="enum"><option value="">${def ? `default ${esc(f.def)}` : "—"}</option>${f.of.map((o) => `<option${v === o ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`; break;
      case "color":
        ctl = `<input type="color" data-k="${esc(key)}" data-t="color" value="${/^#[0-9a-f]{6}$/i.test(v ?? "") ? v : f.def ?? "#888888"}"><input type="text" data-k="${esc(key)}" data-t="color" value="${esc(v ?? "")}" placeholder="${ph}">`; break;
      case "signal": case "str":
        ctl = `<input type="text" data-k="${esc(key)}" data-t="str" value="${esc(v ?? "")}" placeholder="${ph}"${f.t === "signal" ? ` list="avn-signals"` : ""}>${f.t === "signal" && v ? `<button class="x" data-follow="${esc(v)}" title="Select everything using this signal">⇄</button><button class="x" data-trace="${esc(v)}" title="Trace where this signal leads">↪</button>` : ""}`; break;
      case "texture":
        ctl = `<input type="text" data-k="${esc(key)}" data-t="str" value="${esc(v ?? "")}" placeholder="${ph || "assets/…"}" list="avn-textures">`; break;
      case "slider":
        ctl = `<input type="range" data-k="${esc(key)}" data-t="num" min="${f.min}" max="${f.max}" step="${(f.max - f.min) / 100}" value="${esc(v ?? (f.def ?? (f.min + f.max) / 2))}"${v === undefined ? ' class="unset"' : ""}><input type="number" data-k="${esc(key)}" data-t="num" step="any" min="${f.min}" max="${f.max}" value="${esc(v ?? "")}" placeholder="${ph}">`; break;
      case "objsounds": {
        const of = this.schema.object_sounds?.[f.of] ?? {};
        const own = typeof v === "object" && v ? v : {};
        return `<div class="${cls}">${lab}<div class="ctl dim">its own sounds ${clear}</div></div><div class="sub">${Object.entries(of).map(([k, doc]) => this.#soundRef(k, own[k], `${key}#${k}`, "the game's default", doc)).join("")}</div>`;
      }
      case "hulls":
        ctl = `<input type="text" data-k="${esc(key)}" data-t="list" value="${esc((v ?? []).join(", "))}" placeholder="light, medium, heavy (default all)">`; break;
      case "signals":
        ctl = `<input type="text" data-k="${esc(key)}" data-t="list" value="${esc((v ?? []).join(", "))}" placeholder="a, b, c">`; break;
      case "vec2": case "vec3": case "view": {
        const n = f.t === "vec2" ? 2 : f.t === "vec3" ? 3 : 5;
        ctl = Array.from({ length: n }, (_, i) => `<input type="number" step="any" data-k="${esc(key)}" data-t="vec" data-i="${i}" data-n="${n}" value="${esc(Array.isArray(v) ? v[i] ?? "" : "")}">`).join("");
        break;
      }
      case "times":
        ctl = `<input type="text" data-k="${esc(key)}" data-t="times" value="${esc(Array.isArray(v) ? v.join(", ") : v ?? "")}" placeholder="${ph || "3 or 3, 2, 4"}">${unit}`; break;
      case "scale":
        ctl = `<input type="text" data-k="${esc(key)}" data-t="times" value="${esc(Array.isArray(v) ? v.join(", ") : v ?? "")}" placeholder="${ph || "1 or 1, 2, 1"}">`; break;
      case "path":
        return `<div class="${cls}">${lab}<div class="ctl dim">${Array.isArray(v) ? v.length : 0} points ${clear}<button data-do="path-add" data-k="${esc(key)}">+ point</button></div></div><div class="sub">${(Array.isArray(v) ? v : []).map((p, i) => `<div class="listrow">${[0, 1, 2].map((c) => `<input type="number" step="any" data-k="${esc(key)}" data-t="path" data-i="${i}" data-c="${c}" value="${esc(Array.isArray(p) ? p[c] : "")}">`).join("")}<button class="x" data-do="path-del" data-k="${esc(key)}" data-i="${i}">×</button></div>`).join("")}</div>`;
      case "boxes":
        return `<div class="${cls}">${lab}<div class="ctl">${(Array.isArray(v) ? v : []).map((b) => `<button data-sel="${esc(b.id)}" title="${esc(`${b.w}×${b.d}×${b.h} at (${b.x}, ${b.y ?? 0}, ${b.z})`)}">${esc(String(b.id).split(".").pop())}</button>`).join("")}</div></div>`;
      case "collide":
        ctl = `<select data-k="${esc(key)}" data-t="json">${[["false", "no (drawn only)"], ["true", "yes, its shape"], ['"box"', "yes, one box round it"]].map(([val, txt]) => `<option value='${val}'${JSON.stringify(v ?? false) === val ? " selected" : ""}>${txt}</option>`).join("")}</select>`; break;
      case "material": return this.#material(name, f, v, key, cls, lab);
      case "shader": return this.#shader(name, f, v, key, cls, lab);
      default:
        ctl = `<textarea rows="2" data-k="${esc(key)}" data-t="json" placeholder="JSON">${esc(v === undefined ? "" : JSON.stringify(v))}</textarea>`;
    }
    return `<div class="${cls}">${lab}<div class="ctl">${ctl}${clear}</div></div>`;
  }

  #material(name, f, v, key, cls, lab) {
    const m = typeof v === "string" ? { name: v } : v ?? {};
    const lv = this.api.state.lv;
    const own = Object.keys(lv.materials ?? {});
    const opt = (n, doc) => `<option${m.name === n ? " selected" : ""} title="${esc(doc ?? "")}">${esc(n)}</option>`;
    const r = resolveMaterial(lv, v);
    return `<div class="${cls}">${lab}<div class="ctl"><select data-k="${esc(key)}" data-t="mat" data-part="name"><option value="">default (panel)</option>${Object.entries(this.schema.materials).map(([n, d]) => opt(n, d.doc ?? d)).join("")}${own.length ? `<optgroup label="this level's">${own.map((n) => opt(n, lv.materials[n]?.doc)).join("")}</optgroup>` : ""}</select>${v !== undefined ? `<button class="x" data-clear="${esc(key)}">×</button>` : ""}</div></div>
      <div class="sub sounds">sounds: <button class="play" data-play='${esc(JSON.stringify(r.step))}' title="underfoot">▶ step ${esc(soundLabel(r.step))}</button> <button class="play" data-play='${esc(JSON.stringify(r.hit))}' title="when shot">▶ hit ${esc(soundLabel(r.hit))}</button></div>
      <div class="sub">${this.#field("texture", this.schema.material_fields.texture, m.texture, `${key}#texture`)}${this.#field("uv", this.schema.material_fields.uv, m.uv, `${key}#uv`)}${this.#field("tint", this.schema.material_fields.tint, m.tint, `${key}#tint`)}</div>`;
  }

  #shader(name, f, v, key, cls, lab) {
    const s = typeof v === "string" ? { name: v } : v ?? {};
    const lv = this.api.state.lv;
    const names = Object.keys(this.schema.shaders), own = Object.keys(lv.shaders ?? {});
    const opt = (n, doc) => `<option${s.name === n ? " selected" : ""} title="${esc(doc ?? "")}">${esc(n)}</option>`;
    let h = `<div class="${cls}">${lab}<div class="ctl"><select data-k="${esc(key)}" data-t="shader"><option value="">none</option>${names.map((n) => opt(n, this.schema.shaders[n].doc)).join("")}${own.length ? `<optgroup label="this level's">${own.map((n) => opt(n, lv.shaders[n]?.doc)).join("")}</optgroup>` : ""}</select>${v !== undefined ? `<button class="x" data-clear="${esc(key)}">×</button>` : ""}</div></div>`;
    if (s.name && lv.shaders?.[s.name]) {
      // The level's own: its params, numbers or colours.
      const ps = lv.shaders[s.name].params ?? {};
      h += `<div class="sub">${Object.entries(ps).map(([k, d]) => this.#field(k, typeof d === "number" ? { t: "num", def: d } : { t: "color", def: d }, s[k], `${key}#${k}`)).join("")}</div>`;
    } else if (s.name && this.schema.shaders[s.name]) h += `<div class="sub">${Object.entries(this.schema.shaders[s.name].params).map(([k, pf]) => this.#field(k, pf, s[k], `${key}#${k}`)).join("")}</div>`;
    return h;
  }

  /** The level's own materials and shaders as forms (or JSON), their sounds, and every sound. */
  #looks(lv) {
    const mats = lv.materials ?? {}, shs = lv.shaders ?? {};
    const md = this.schema.material_def;
    const open = this.openLooks ??= new Set();
    let h = `<h4>Materials and shaders</h4><details class="sub looks" data-looks${Object.keys(mats).length + Object.keys(shs).length ? " open" : ""}><summary>this level's own: ${Object.keys(mats).length} materials, ${Object.keys(shs).length} shaders</summary>`;
    for (const [n, d] of Object.entries(mats)) {
      const r = resolveMaterial(lv, n);
      const base = resolveMaterial({}, d.base ?? "panel");
      const k = (f) => `lk:mat:${n}:${f}`;
      h += `<details class="look" data-look-open="mat:${esc(n)}"${open.has(`mat:${n}`) ? " open" : ""}><summary><b>${esc(n)}</b> <span class="dim">on ${esc(r.base)}</span>${d.color ? ` <span class="sw" style="background:${safeColor(d.color)}"></span>` : ""}</summary>
        <div class="actions"><button class="play" data-play='${esc(JSON.stringify(r.step))}'>▶ step</button><button class="play" data-play='${esc(JSON.stringify(r.hit))}'>▶ hit</button><button data-json="material" data-name="${esc(n)}">JSON</button><button data-look="material" data-name="${esc(n)}" data-del="1">Remove</button></div>`;
      for (const [f, spec] of Object.entries(md)) {
        if (f === "sound") continue;
        if (f === "texture") { h += this.#field(f, { ...spec, t: "texture" }, d[f], k(f)); continue; }
        if (spec.min !== undefined && spec.max !== undefined) { h += this.#field(f, { ...spec, t: "slider" }, d[f], k(f)); continue; }
        h += this.#field(f, spec, d[f], k(f));
      }
      h += this.#soundRef("step sound", d.sound?.step, k("sound.step"), base.step, "underfoot") + this.#soundRef("hit sound", d.sound?.hit, k("sound.hit"), base.hit, "when shot");
      h += `<textarea rows="3" data-look="material" data-name="${esc(n)}" hidden spellcheck="false">${esc(JSON.stringify(d, null, 1))}</textarea></details>`;
    }
    for (const [n, d] of Object.entries(shs)) {
      const k = (f) => `lk:shd:${n}:${f}`;
      h += `<details class="look" data-look-open="shd:${esc(n)}"${open.has(`shd:${n}`) ? " open" : ""}><summary><b>${esc(n)}</b> <span class="dim">shader</span></summary>
        <div class="actions"><button data-json="shader" data-name="${esc(n)}">JSON</button><button data-look="shader" data-name="${esc(n)}" data-del="1">Remove</button></div>
        <div class="field"><label title="its knobs; a surface using the shader may set them">params</label><div class="ctl"><button data-do="param-num" data-name="${esc(n)}">+ number</button><button data-do="param-col" data-name="${esc(n)}">+ colour</button></div></div>
        <div class="sub">${Object.entries(d.params ?? {}).map(([p, v]) => `<div class="listrow"><input type="text" data-pname="${esc(p)}" data-name="${esc(n)}" value="${esc(p)}" title="rename">${typeof v === "number" ? `<input type="number" step="any" data-k="${esc(k(`param.${p}`))}" data-t="num" value="${esc(v)}">` : `<input type="color" data-k="${esc(k(`param.${p}`))}" data-t="color" value="${esc(v)}">`}<button class="x" data-do="param-del" data-name="${esc(n)}" data-p="${esc(p)}">×</button></div>`).join("")}</div>
        ${["color", "emissive", "opacity"].map((f) => `<div class="field formula"><label title="${esc(this.schema.shader_def.fields[f].doc)}">${f}</label><div class="ctl"><textarea rows="2" data-k="${esc(k(f))}" data-t="formula" data-name="${esc(n)}" data-out="${f}" spellcheck="false" placeholder="${f === "color" ? "base" : "none"}">${esc(d[f] ?? "")}</textarea></div></div>`).join("")}
        <p class="err" data-err="${esc(n)}"></p>
        ${this.#field("doc", this.schema.shader_def.fields.doc, d.doc, k("doc"))}
        <textarea rows="4" data-look="shader" data-name="${esc(n)}" hidden spellcheck="false">${esc(JSON.stringify(d, null, 1))}</textarea></details>`;
    }
    h += `<div class="actions"><button data-do="new-material">New material</button><button data-do="new-shader">New shader</button></div>`;
    h += `<p class="dim">A material builds on a built-in one and may have its own sounds. Shader formulas: ${esc(this.schema.shader_def.formulas)} Changes show in the view as you make them.</p></details>`;
    const sounds = window.__avnSounds;
    if (sounds) {
      const files = window.__avnSoundFiles ?? [];
      h += `<details class="sub"><summary>hear the sounds (${Object.keys(sounds).length} of the game's, ${files.length} files)</summary><div class="soundlist">${Object.entries(sounds).map(([n, x]) => `<button class="play" data-play='${esc(JSON.stringify(n))}' title="${esc(x.seconds ?? "?")} s${x.loops ? ", loops" : ""}">▶ ${esc(n)}</button>`).join("")}${files.map((f) => `<button class="play" data-play='${esc(JSON.stringify(f.sound))}'>▶ ${esc(f.sound.replace(/^assets\//, ""))}</button>`).join("")}</div><p class="dim">The game's are Avara's recordings; files in assets/ are added in the Library tab (made there by synthesis, or uploaded).</p></details>`;
    }
    return h;
  }

  /** Reads a control's value; undefined means "remove". */
  #value(el) {
    const t = el.dataset.t;
    const raw = el.value.trim();
    if (raw === "" && !["vec", "path"].includes(t)) return undefined;
    switch (t) {
      case "num": return Number(raw);
      case "int": return Math.round(Number(raw));
      case "bool": return raw === "true";
      case "color": return raw.startsWith("#") ? raw : `#${raw}`;
      case "list": return raw.split(/[,\s]+/).filter(Boolean);
      case "times": { const p = raw.split(/[,\s]+/).filter(Boolean).map(Number); return p.length === 1 ? p[0] : p; }
      case "json": return JSON.parse(raw);
      default: return raw;
    }
  }

  /** The current value at a key, and a function writing a new one. */
  #target(key) {
    const st = this.api.state;
    const [where, ...rest] = key.split(":");
    if (where === "t") {
      const [id, field] = [rest[0], rest.slice(1).join(":")];
      const [f, part] = field.split("#");
      const cur = st.find(id)?.t[f];
      return { cur, part, fname: f, write: (v) => this.api.update(id, { [f]: v === undefined ? null : v }) };
    }
    if (where === "m") {
      const [f, part] = rest[0].split("#");
      return { cur: undefined, part, fname: f, write: (v) => this.api.updateMany(this.ids, { [f]: v === undefined ? null : v }) };
    }
    if (where === "l") {
      const [path, part] = rest.join(":").split("#");
      const [top, sub] = path.split(".");
      if (sub) {
        const obj = { ...(st.lv[top] ?? {}) };
        return { cur: obj[sub], part, write: (v) => { if (v === undefined) delete obj[sub]; else obj[sub] = v; return this.api.setLevel({ [top]: Object.keys(obj).length ? obj : null }); } };
      }
      return { cur: st.lv[top], part, write: (v) => this.api.setLevel({ [top]: v === undefined ? null : v }) };
    }
    if (where === "lk") {
      // A field of the level's own material or shader: the whole definition is sent again.
      const [kind, name, ...fp] = rest;
      const [field, part] = fp.join(":").split("#");
      const tool = kind === "mat" ? "define_material" : "define_shader";
      const def = structuredClone((kind === "mat" ? st.lv.materials : st.lv.shaders)?.[name] ?? {});
      const send = () => this.api.act(tool, { name, def });
      const [top, sub] = field.split(".");
      if (sub) {
        const holder = top === "param" ? "params" : top;
        return { cur: def[holder]?.[sub], fname: top, write: (v) => { def[holder] = { ...(def[holder] ?? {}) }; if (v === undefined) delete def[holder][sub]; else def[holder][sub] = v; if (!Object.keys(def[holder]).length) delete def[holder]; return send(); } };
      }
      return { cur: def[field], part, fname: field, write: (v) => { if (v === undefined) delete def[field]; else def[field] = v; return send(); } };
    }
    if (where === "lights") {
      const L = structuredClone(st.lv.lights ?? { ambient: { i: 0.4, c: "#ffffff" }, dir: [{ i: 0.4, a: 45, b: 20, c: "#ffffff" }, { i: 0.3, a: 20, b: 200, c: "#ffffff" }] });
      const [slot, k] = rest;
      const obj = slot === "ambient" ? (L.ambient ??= {}) : L.dir[Number(slot.split(".")[1])];
      return { cur: obj[k], write: (v) => { if (v === undefined) delete obj[k]; else obj[k] = v; return this.api.setLevel({ lights: L }); } };
    }
    if (where === "lamps") {
      const lamps = structuredClone(st.lv.lamps ?? []);
      const [i, k] = rest;
      return { cur: lamps[i][k], write: (v) => { if (v === undefined) delete lamps[i][k]; else lamps[i][k] = v; return this.api.setLevel({ lamps }); } };
    }
    return null;
  }

  async #onChange(e) {
    const lk = e.target.closest("textarea[data-look]");
    if (lk) {
      let def;
      try { def = JSON.parse(lk.value); } catch { lk.classList.add("bad"); return; }
      lk.classList.remove("bad");
      try { await this.api.act(lk.dataset.look === "material" ? "define_material" : "define_shader", { name: lk.dataset.name, def }); } catch { lk.classList.add("bad"); }
      return;
    }
    const pn = e.target.closest("input[data-pname]");
    if (pn) {
      // Renaming a shader's param.
      const name = pn.dataset.name, def = structuredClone(this.api.state.lv.shaders?.[name] ?? {});
      const nn = pn.value.trim();
      if (!nn || nn === pn.dataset.pname) return;
      def.params = Object.fromEntries(Object.entries(def.params ?? {}).map(([k, v]) => [k === pn.dataset.pname ? nn : k, v]));
      await this.api.act("define_shader", { name, def }).catch(() => this.show(this.ids));
      return;
    }
    const el = e.target.closest("[data-k]");
    if (!el) return;
    const key = el.dataset.k;
    const tg = this.#target(key);
    if (!tg) return;
    try {
      let v;
      const t = el.dataset.t;
      if (t === "vec") {
        const n = Number(el.dataset.n);
        const inputs = [...this.el.querySelectorAll(`[data-k="${CSS.escape(key)}"][data-t="vec"]`)];
        const vals = inputs.map((x) => (x.value === "" ? null : Number(x.value)));
        v = vals.every((x) => x === null) ? undefined : vals.map((x) => x ?? 0);
        if (v && v.length !== n) return;
      } else if (t === "path") {
        const pts = structuredClone(tg.cur ?? []);
        pts[Number(el.dataset.i)][Number(el.dataset.c)] = Number(el.value);
        v = pts;
      } else if (t === "mat") {
        v = el.value || undefined;
        if (v && tg.cur && typeof tg.cur === "object") v = { ...tg.cur, name: v };
      } else if (t === "shader") {
        v = el.value ? { name: el.value } : undefined;
      } else if (t === "snd") {
        // A sound picker: the name and its pitch, keeping any volume it had.
        const row = el.closest(".ctl");
        const sound = row.querySelector('[data-p="sound"]').value;
        const rate = Number(row.querySelector('[data-p="rate"]').value);
        const cur = tg.part ? (tg.cur && typeof tg.cur === "object" ? tg.cur[tg.part] : undefined) : tg.cur;
        const volume = typeof cur === "object" ? cur?.volume : undefined;
        if (!sound) v = undefined;
        else if ((rate && Math.abs(rate - 1) > 1e-6) || volume !== undefined) v = { sound, ...(rate && Math.abs(rate - 1) > 1e-6 ? { rate } : {}), ...(volume !== undefined ? { volume } : {}) };
        else v = sound;
      } else if (t === "formula") {
        v = el.value.trim() || undefined;
      } else v = this.#value(el);
      if (tg.part) {
        // A part of a material or shader object.
        let obj = typeof tg.cur === "string" ? { name: tg.cur } : { ...(tg.cur ?? {}) };
        if (v === undefined) delete obj[tg.part]; else obj[tg.part] = v;
        if (tg.fname === "material" && !obj.name && Object.keys(obj).length) obj.name = "panel";
        v = Object.keys(obj).length === 1 && obj.name ? obj.name : Object.keys(obj).length ? obj : undefined;
        if (tg.fname === "shader" && v && typeof v === "string") v = { name: v };
      }
      if (t === "color" && el.type === "color") { const txt = el.parentElement.querySelector('input[type="text"]'); if (txt) txt.value = v; }
      if (el.type !== "range" && el.dataset.t !== "formula") el.blur();
      await tg.write(v);
    } catch (err) {
      // A formula keeps what was typed, marked; anything else goes back to the old value.
      if (el.dataset.t === "formula") { el.classList.add("bad"); el.title = String(err?.message ?? err); return; }
      this.show(this.ids);
    }
  }

  async #onClick(e) {
    const b = e.target.closest("button, a");
    if (!b) return;
    const st = this.api.state;
    if (b.dataset.sel) { e.preventDefault(); this.api.select([b.dataset.sel]); return; }
    if (b.dataset.follow) {
      const s = b.dataset.follow;
      const ids = (st.lv.objects ?? []).filter((o) => Object.values(o).some((v) => v === s || (Array.isArray(v) && v.includes(s)))).map((o) => o.id);
      this.api.select(ids); return;
    }
    if (b.dataset.clear) { const tg = this.#target(b.dataset.clear); if (tg) { if (tg.part) { const obj = { ...(typeof tg.cur === "object" ? tg.cur : { name: tg.cur }) }; delete obj[tg.part]; await tg.write(Object.keys(obj).length ? obj : undefined); } else await tg.write(undefined); } return; }
    if (b.dataset.play) { playSound(JSON.parse(b.dataset.play)).catch(() => {}); return; }
    if (b.dataset.json) { const ta = b.closest(".look").querySelector("textarea[data-look]"); ta.hidden = !ta.hidden; b.classList.toggle("on", !ta.hidden); return; }
    if (b.dataset.trace) {
      const row = b.closest(".field"), signal = b.dataset.trace, ids = JSON.stringify(this.ids);
      row.nextElementSibling?.classList.contains("trace") && row.nextElementSibling.remove();
      this.traced = null;
      let html;
      try {
        const r = await this.api.tool("trace_signal", { level: st.level, signal });
        const lines = Array.isArray(r.trace) ? r.trace : String(r.trace).split("\n");
        html = `<div class="trace sub">${lines.map((l) => `<div>${esc(l)}</div>`).join("") || `<div class="dim">nothing listens for it</div>`}</div>`;
      } catch (err) {
        html = `<div class="trace sub err">${esc(err?.message ?? err)}</div>`;
      }
      this.traced = { ids, signal, html };
      this.#showTrace();
      return;
    }
    if (b.dataset.look && b.dataset.del) { await this.api.act(b.dataset.look === "material" ? "define_material" : "define_shader", { name: b.dataset.name, def: null }).catch(() => {}); return; }
    const d = b.dataset.do;
    if (!d) return;
    if (d === "new-material" || d === "new-shader") {
      const name = prompt(`Name for the new ${d.slice(4)} (letters, digits, - and _):`);
      if (!name) return;
      const def = d === "new-material" ? { base: "panel" } : { params: { speed: 1 }, color: "mix(base, #ffcc00, 0.5 + 0.5 * sin(time * speed))" };
      (this.openLooks ??= new Set()).add(`${d === "new-material" ? "mat" : "shd"}:${name}`);
      await this.api.act(d === "new-material" ? "define_material" : "define_shader", { name, def }).catch(() => {});
      return;
    }
    if (d === "param-num" || d === "param-col") {
      const name = b.dataset.name, def = structuredClone(st.lv.shaders?.[name] ?? {});
      def.params = { ...(def.params ?? {}) };
      let i = 1; while (`${d === "param-num" ? "k" : "tint"}${i}` in def.params) i++;
      def.params[`${d === "param-num" ? "k" : "tint"}${i}`] = d === "param-num" ? 1 : "#ffffff";
      await this.api.act("define_shader", { name, def }).catch(() => {});
      return;
    }
    if (d === "param-del") {
      const name = b.dataset.name, def = structuredClone(st.lv.shaders?.[name] ?? {});
      delete def.params?.[b.dataset.p];
      if (def.params && !Object.keys(def.params).length) delete def.params;
      await this.api.act("define_shader", { name, def }).catch(() => {});
      return;
    }
    if (d === "array-line" || d === "array-circle") {
      const n = (id) => this.el.querySelector(`#${id}`).value;
      const count = Math.round(Number(n("rp-count")));
      const args = d === "array-line" ? { count, step: [Number(n("rp-dx")), Number(n("rp-dy")), Number(n("rp-dz"))] } : { count, around: [Number(n("rp-ax")), Number(n("rp-az"))], ...(n("rp-angle") !== "" ? { angle: Number(n("rp-angle")) } : {}) };
      const r = await this.api.act("array", { ids: this.ids, ...args }).catch(() => null);
      if (r?.ids) this.api.select([...this.ids, ...r.ids]);
      return;
    }
    if (d === "frame") this.api.frame(this.ids);
    if (d === "dup") this.api.duplicate();
    if (d === "del") this.api.remove(this.ids);
    if (d === "rot90") this.api.transform({ rotate: 90 });
    if (d.startsWith("mirror-")) this.api.mirror({ axis: d.slice(7) });
    if (d === "addbox") { const m = st.find(this.ids[0]).t; const b0 = m.boxes[m.boxes.length - 1]; await postTool("add", { level: st.level, type: "box", to: m.id, fields: { ...b0, id: undefined, x: (b0.x ?? 0) + b0.w } }); }
    if (d === "path-add" || d === "path-del") {
      const tg = this.#target(b.dataset.k);
      const pts = structuredClone(tg.cur ?? []);
      if (d === "path-add") { const lastP = pts[pts.length - 1] ?? [0, 0, 0]; pts.push([r3(lastP[0] + 5), lastP[1], lastP[2]]); }
      else pts.splice(Number(b.dataset.i), 1);
      await tg.write(pts.length ? pts : undefined);
    }
    if (d.startsWith("clear-")) await this.api.setLevel({ [d.slice(6)]: null });
    if (d === "dir-add" || d === "dir-del") {
      const L = structuredClone(st.lv.lights ?? { ambient: { i: 0.4, c: "#ffffff" }, dir: [{ i: 0.4, a: 45, b: 20, c: "#ffffff" }, { i: 0.3, a: 20, b: 200, c: "#ffffff" }] });
      L.dir ??= [];
      if (d === "dir-add") L.dir.push({ i: 0.2, a: 30, b: 120, c: "#ffffff" }); else L.dir.splice(Number(b.dataset.i), 1);
      await this.api.setLevel({ lights: L });
    }
    if (d === "lamp-add" || d === "lamp-del") {
      const lamps = structuredClone(st.lv.lamps ?? []);
      if (d === "lamp-add") lamps.push({ at: [0, 12, 0], to: [0, 0, 8], angle: 0.5, c: "#ffe9b0", i: 0.3 }); else lamps.splice(Number(b.dataset.i), 1);
      await this.api.setLevel({ lamps: lamps.length ? lamps : null });
    }
  }
}

// Texture files for autocompletion, kept fresh by the page.
const tl = document.createElement("datalist");
tl.id = "avn-textures";
document.body.appendChild(tl);
export function setTextures(list) { tl.innerHTML = list.map((t) => `<option value="${esc(t)}">`).join(""); }

// Signal names for autocompletion, kept fresh by the page.
const dl = document.createElement("datalist");
dl.id = "avn-signals";
document.body.appendChild(dl);
setInterval(() => {
  const st = window.__avn;
  if (!st?.lv) return;
  const names = new Set();
  for (const o of st.lv.objects ?? []) for (const [k, v] of Object.entries(o)) {
    if (k === "type" || k === "id" || k === "text" || k === "name" || k === "ride" || k === "item" || k === "side" || k === "mode" || k === "watch") continue;
    if (typeof v === "string" && !v.startsWith("#")) names.add(v);
    if (k === "inputs" && Array.isArray(v)) v.forEach((s) => names.add(s));
  }
  const html = [...names].sort().map((n) => `<option value="${esc(n)}">`).join("");
  if (dl.innerHTML !== html) dl.innerHTML = html;
}, 1500);
