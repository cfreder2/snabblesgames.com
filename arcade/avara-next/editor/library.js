// The Library tab: the files every level can use (upload textures, meshes and sounds; see,
// hear and use them), a sound maker (make_sound's synthesizer, with a preview before
// saving), copying another level's materials and shaders, and importing, downloading or
// deleting a level. Everything goes through the same tools an agent calls.
import { assetUrl, levelFileUrl } from "./where.js";
import { playSound, playBytes } from "./inspector.js";

import { esc } from "./esc.js";
const KINDS = { png: "texture", jpg: "texture", jpeg: "texture", webp: "texture", glb: "mesh", wav: "sound", mp3: "sound", ogg: "sound" };
const MAX = 8 * 1024 * 1024;

export class Library {
  constructor(el, api) {
    this.el = el;
    this.api = api;
    this.assets = null;
    this.sounds = null;
    this.spec = null; // the sound maker's layers, when edited by hand
    this.from = null; // { name, lv } for copying looks
    el.addEventListener("click", (e) => this.#click(e));
    el.addEventListener("change", (e) => this.#change(e));
    el.addEventListener("input", (e) => { if (e.target.matches("input[type=range]")) this.#showKnobs(); if (e.target.id === "snd-spec") this.spec = "edited"; });
    for (const target of [el, api.dropTarget]) {
      target.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.types ?? [])].includes("Files")) { e.preventDefault(); el.querySelector(".drop")?.classList.add("over"); } });
      target.addEventListener("dragleave", () => el.querySelector(".drop")?.classList.remove("over"));
      target.addEventListener("drop", (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); el.querySelector(".drop")?.classList.remove("over"); this.upload([...e.dataTransfer.files]); });
    }
  }

  async refresh() {
    try {
      [this.assets, this.sounds] = await Promise.all([this.api.tool("list_assets", {}), this.api.tool("list_sounds", {})]);
    } catch (e) { this.el.innerHTML = `<p class="dim">${esc(e.message)}</p>`; return; }
    this.render();
  }

  render() {
    const a = this.assets, s = this.sounds;
    if (!a || !s) return;
    const keep = this.#keep();
    const levels = this.api.state.levels.filter((l) => l.name !== this.api.state.level && !l.broken);
    let h = `<h4>Files for every level</h4>
      <div class="drop">Drop textures (png, jpg, webp), meshes (glb) or sounds (wav, mp3, ogg) here or on the view, or <button data-do="choose">choose files</button></div>
      <input type="file" id="lib-file" multiple accept=".png,.jpg,.jpeg,.webp,.glb,.wav,.mp3,.ogg" hidden>
      <details class="sub" open data-keep="tex"><summary>textures (${a.textures.length})</summary>
        ${a.textures.length ? `<div class="thumbs">${a.textures.map((t) => `<button class="thumb" data-tex="${esc(t)}" title="Click: use on the selected things"><img src="${esc(assetUrl(t))}" alt=""><span>${esc(t.replace(/^assets\//, ""))}</span></button>`).join("")}</div><p class="dim">Click one to put it on what is selected.</p>` : `<p class="dim">None yet.</p>`}</details>
      <details class="sub" data-keep="mesh"><summary>meshes (${a.meshes.length})</summary>
        ${a.meshes.length ? `<div class="palette">${a.meshes.map((m) => `<button data-mesh="${esc(m)}" title="Add it as a prop where you're looking">${esc(m.replace(/^assets\//, ""))}</button>`).join("")}</div><p class="dim">Click one to add it as a prop.</p>` : `<p class="dim">None yet.</p>`}</details>
      <details class="sub" data-keep="snd"><summary>sound files (${s.files.length})</summary>
        ${s.files.length ? `<div class="soundlist">${s.files.map((f) => `<button class="play" data-play='${esc(JSON.stringify(f.sound))}' title="${f.seconds ?? "?"} s">▶ ${esc(f.sound.replace(/^assets\//, ""))}</button>`).join("")}</div><p class="dim">Pick them in any sound list (materials, doors, goodies…).</p>` : `<p class="dim">None yet. Make one below or drop a recording.</p>`}</details>`;

    h += `<h4>Make a sound</h4>
      <div class="field"><label>name</label><div class="ctl"><input type="text" id="snd-name" value="${esc(keep.name ?? "sound1")}"></div></div>
      <div class="field"><label>start from</label><div class="ctl"><select id="snd-preset">${Object.entries(s.presets).map(([k, d]) => `<option value="${k}" title="${esc(d)}"${keep.preset === k ? " selected" : ""}>${k}: ${esc(d)}</option>`).join("")}</select></div></div>
      <div class="field"><label>pitch</label><div class="ctl"><input type="range" id="snd-pitch" min="-2" max="2" step="0.05" value="${keep.pitch ?? 0}"><span class="unit" id="snd-pitch-v"></span></div></div>
      <div class="field"><label>length</label><div class="ctl"><input type="range" id="snd-stretch" min="-2" max="2" step="0.05" value="${keep.stretch ?? 0}"><span class="unit" id="snd-stretch-v"></span></div></div>
      <div class="field"><label>bits</label><div class="ctl"><select id="snd-bits"><option value="8"${keep.bits !== "16" ? " selected" : ""}>8 (as Avara's own)</option><option value="16"${keep.bits === "16" ? " selected" : ""}>16</option></select><label class="inline"><input type="checkbox" id="snd-loop"${keep.loop ? " checked" : ""}> loops</label></div></div>
      <details class="sub" data-keep="layers"><summary>layers (JSON)</summary><textarea id="snd-spec" rows="7" spellcheck="false">${esc(keep.spec ?? "")}</textarea>
        <p class="dim">Each layer: wave (sine, square, saw, triangle, noise), freq and to (Hz, a sweep), start, attack, hold, decay (s), volume, filter { type: lowpass, highpass or bandpass, freq, to, q }, vibrato { rate, depth }. Edit it and the preset is ignored; pick a preset to start again.</p></details>
      <div class="actions"><button data-do="snd-preview">▶ Preview</button><button data-do="snd-save" class="primary">Save</button></div>
      <p class="dim" id="snd-out">${esc(keep.out ?? "Made by synthesis into a WAV file in levels/assets/sounds/. The game's own sounds are Avara's recordings.")}</p>`;

    h += `<h4>Copy materials and shaders</h4>
      <div class="row"><select id="cl-from"><option value="">from level…</option>${levels.map((l) => `<option value="${esc(l.name)}"${this.from?.name === l.name ? " selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>
      <div id="cl-list">${this.#fromList()}</div>`;

    h += `<h4>Levels</h4>
      <div class="actions"><button data-do="import">Import a level file…</button><button data-do="download">Download this level</button><button data-do="delete-level">Delete this level…</button></div>
      <input type="file" id="lib-json" accept=".json,application/json" hidden>`;
    this.el.innerHTML = h;
    for (const d of this.el.querySelectorAll("details[data-keep]")) if (keep.open?.has(d.dataset.keep)) d.open = true; else if (keep.open && !keep.open.has(d.dataset.keep)) d.open = false;
    this.#showKnobs();
    if (!keep.spec) this.#loadPreset();
  }

  /** What the person had typed, so a refresh doesn't wipe it. */
  #keep() {
    const v = (id) => this.el.querySelector(`#${id}`);
    if (!v("snd-name")) return {};
    return {
      name: v("snd-name").value, preset: v("snd-preset").value, pitch: v("snd-pitch").value, stretch: v("snd-stretch").value,
      bits: v("snd-bits").value, loop: v("snd-loop").checked, spec: v("snd-spec").value, out: v("snd-out").textContent,
      open: new Set([...this.el.querySelectorAll("details[data-keep]")].filter((d) => d.open).map((d) => d.dataset.keep)),
    };
  }

  #fromList() {
    const f = this.from;
    if (!f) return "";
    const mats = Object.keys(f.lv.materials ?? {}), shs = Object.keys(f.lv.shaders ?? {});
    if (!mats.length && !shs.length) return `<p class="dim">${esc(f.name)} has no materials or shaders of its own.</p>`;
    const box = (kind, n) => `<label class="inline"><input type="checkbox" data-copy="${kind}" value="${esc(n)}" checked> ${esc(n)}</label>`;
    return `<div class="sub">${mats.length ? `<div>materials: ${mats.map((n) => box("materials", n)).join(" ")}</div>` : ""}${shs.length ? `<div>shaders: ${shs.map((n) => box("shaders", n)).join(" ")}</div>` : ""}
      <div class="row"><label class="inline"><input type="checkbox" id="cl-replace"> replace ones with the same name</label><button data-do="copy-looks">Copy</button></div></div>`;
  }

  #showKnobs() {
    const p = this.el.querySelector("#snd-pitch"), s = this.el.querySelector("#snd-stretch");
    if (!p) return;
    this.el.querySelector("#snd-pitch-v").textContent = `×${(2 ** Number(p.value)).toFixed(2)}`;
    this.el.querySelector("#snd-stretch-v").textContent = `×${(2 ** Number(s.value)).toFixed(2)}`;
  }

  /** The preset's layers, for the JSON box. */
  async #loadPreset() {
    const preset = this.el.querySelector("#snd-preset")?.value;
    if (!preset) return;
    try {
      const r = await this.api.tool("make_sound", { name: "preview", spec: { preset }, preview: true });
      const { loop, ...rest } = r.spec;
      this.el.querySelector("#snd-spec").value = JSON.stringify(rest, null, 1);
      this.el.querySelector("#snd-loop").checked = !!loop;
      this.spec = null;
    } catch {}
  }

  /** The description to send: the preset (or the edited layers) with the knobs. */
  #specNow() {
    const v = (id) => this.el.querySelector(`#${id}`);
    let base;
    if (this.spec === "edited") {
      try { base = JSON.parse(v("snd-spec").value); } catch { throw new Error("the layers box isn't valid JSON"); }
    } else base = { preset: v("snd-preset").value };
    const pitch = 2 ** Number(v("snd-pitch").value), stretch = 2 ** Number(v("snd-stretch").value);
    const spec = { ...base, bits: Number(v("snd-bits").value), loop: v("snd-loop").checked };
    if (Math.abs(pitch - 1) > 1e-3) spec.pitch = Math.round(pitch * 1000) / 1000;
    if (Math.abs(stretch - 1) > 1e-3) spec.stretch = Math.round(stretch * 1000) / 1000;
    return spec;
  }

  async upload(files) {
    let done = 0;
    for (const f of files) {
      const ext = f.name.split(".").pop().toLowerCase();
      const kind = KINDS[ext];
      if (!kind) { this.api.toast(`${f.name}: not a png, jpg, webp, glb, wav, mp3 or ogg`, true); continue; }
      if (f.size > MAX) { this.api.toast(`${f.name}: assets are limited to 8 MB`, true); continue; }
      const clean = f.name.replace(/[^\w.-]+/g, "-").replace(/^-+/, "");
      const file = kind === "sound" ? `sounds/${clean}` : clean;
      const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
      try { await this.api.tool("add_asset", { file, base64 }); done++; } catch (e) { this.api.toast(`${f.name}: ${e.message}`, true); }
    }
    if (done) this.api.toast(`Added ${done} file${done > 1 ? "s" : ""} to levels/assets`);
    await this.refresh();
  }

  async #change(e) {
    const t = e.target;
    if (t.id === "lib-file") { this.upload([...t.files]); t.value = ""; return; }
    if (t.id === "lib-json") { const f = t.files[0]; t.value = ""; if (f) this.#import(f); return; }
    if (t.id === "snd-preset") { this.#loadPreset(); return; }
    if (t.id === "cl-from") {
      this.from = t.value ? { name: t.value, lv: (await this.api.get(`/api/level/${encodeURIComponent(t.value)}`)).json } : null;
      this.el.querySelector("#cl-list").innerHTML = this.#fromList();
    }
  }

  async #click(e) {
    const b = e.target.closest("button");
    if (!b) return;
    const api = this.api, st = api.state;
    if (b.dataset.play) { playSound(JSON.parse(b.dataset.play)).catch(() => {}); return; }
    if (b.dataset.tex) { await this.#useTexture(b.dataset.tex); return; }
    if (b.dataset.mesh) {
      const { level, selectionRevision } = st;
      const p = api.here();
      const r = await api.act("add", { type: "prop", fields: { mesh: b.dataset.mesh, x: p.x, z: p.z, ...(p.y > 0.05 ? { y: p.y } : {}) } });
      // Saving can take longer than the user's next selection.
      if (st.level === level && st.selectionRevision === selectionRevision) api.select(r.ids.slice(0, 1));
      return;
    }
    const d = b.dataset.do;
    if (d === "choose") this.el.querySelector("#lib-file").click();
    if (d === "snd-preview" || d === "snd-save") {
      const out = this.el.querySelector("#snd-out");
      const name = this.el.querySelector("#snd-name").value.trim();
      let spec;
      try { spec = this.#specNow(); } catch (err) { out.textContent = err.message; out.className = "err"; return; }
      try {
        if (d === "snd-preview") {
          const r = await api.tool("make_sound", { name: /^[a-z][\w-]{0,39}$/i.test(name) ? name : "preview", spec, preview: true });
          const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
          await playBytes(bytes.buffer);
          out.textContent = `${r.seconds} s, ${r.bits}-bit, ${r.rate} Hz. Not saved yet.`; out.className = "dim";
        } else {
          const r = await api.tool("make_sound", { name, spec });
          out.textContent = `Saved ${r.sound} (${r.seconds} s). Pick it in any sound list.`; out.className = "ok";
          await this.refresh();
        }
      } catch (err) { out.textContent = err.message; out.className = "err"; }
      return;
    }
    if (d === "copy-looks") {
      const pick = (kind) => [...this.el.querySelectorAll(`input[data-copy="${kind}"]`)];
      const names = (kind) => pick(kind).filter((x) => x.checked).map((x) => x.value);
      const r = await api.act("copy_looks", { from: this.from.name, materials: names("materials"), shaders: names("shaders"), replace: this.el.querySelector("#cl-replace").checked }).catch(() => null);
      if (r) api.toast(r.summary ?? "Copied");
      return;
    }
    if (d === "import") this.el.querySelector("#lib-json").click();
    if (d === "download") {
      const r = await fetch(levelFileUrl(st.level));
      const url = URL.createObjectURL(new Blob([await r.text()], { type: "application/json" }));
      Object.assign(document.createElement("a"), { href: url, download: `${st.level}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
    if (d === "delete-level") {
      const name = st.level;
      if (!confirm(`Delete the level "${name}"? Its file is removed; undo can't bring it back.`)) return;
      try { await api.tool("delete_level", { level: name, confirm: true }); } catch (err) { api.toast(err.message, true); return; }
      await api.loadLevels();
      const next = st.levels.find((l) => !l.broken);
      if (next) await api.openLevel(next.name);
      api.toast(`Deleted ${name}`);
    }
  }

  async #import(f) {
    const api = this.api;
    let text = await f.text();
    try { JSON.parse(text); } catch { api.toast(`${f.name} isn't JSON`, true); return; }
    const guess = f.name.replace(/\.json$/i, "").replace(/[^\w-]+/g, "-");
    const name = prompt("Save it as level (letters, digits, - and _):", guess);
    if (!name) return;
    if (api.state.levels.some((l) => l.name === name) && !confirm(`A level called "${name}" exists. Replace it?`)) return;
    try {
      const r = await api.tool("import_level", { level: name, json: text });
      await api.loadLevels();
      await api.openLevel(name);
      api.toast(r.errors?.length ? `Imported with ${r.errors.length} problems: see Check` : `Imported ${name}`, !!r.errors?.length);
    } catch (err) { api.toast(err.message, true); }
  }

  /** Puts a texture on every selected thing that has a material. */
  async #useTexture(tex) {
    const api = this.api, st = api.state;
    const edits = [];
    for (const id of st.sel) {
      const f = st.find(id);
      if (!f) continue;
      const fields = f.kind === "solid" || f.kind === "box" ? st.schema.solid.fields : f.kind === "prop" ? st.schema.prop.fields : st.schema.objects[f.t.type]?.fields;
      if (!fields?.material) continue;
      const m = typeof f.t.material === "string" ? { name: f.t.material } : { ...(f.t.material ?? {}) };
      m.name ??= "panel";
      m.texture = tex;
      edits.push({ op: "update", id, fields: { material: m } });
    }
    if (!edits.length) { api.toast("Select solids, doors, crates or props first: the texture goes on them", true); return; }
    await api.act("batch", { edits });
    api.toast(`${tex.replace(/^assets\//, "")} on ${edits.length} thing${edits.length > 1 ? "s" : ""}`);
  }
}
