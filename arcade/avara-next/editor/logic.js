// The level's program: objects as nodes, signals as wires from sender to listener, laid
// out in columns by how far each object is from the first tick. Click a node to select it.
import { esc } from "./esc.js";

export function renderLogic(el, lv, g, sel, onSelect) {
  const byId = new Map((lv.objects ?? []).map((o) => [o.id, o]));
  const nodes = new Map(); // id -> { id, label, col }
  const edges = []; // { from, to, signal, field }
  const node = (id) => {
    if (!nodes.has(id)) {
      const o = byId.get(id);
      const label = id === "level" ? "level start" : id === "mission" ? "mission" : `${o?.type ?? "?"} ${id}${o?.name ? ` ${o.name}` : o?.text ? ` “${String(o.text).slice(0, 14)}”` : o?.item ? ` ${o.item}` : ""}`;
      nodes.set(id, { id, label, col: -1 });
    }
    return nodes.get(id);
  };
  for (const [name, s] of Object.entries(g.signals)) {
    const senders = s.senders.length ? s.senders : [{ id: `?${name}`, field: "nothing sends it" }];
    for (const a of senders) for (const b of s.listeners) {
      node(a.id); node(b.id);
      edges.push({ from: a.id, to: b.id, signal: name, field: `${a.field} → ${b.field}` });
    }
    if (!s.listeners.length) for (const a of s.senders) { node(a.id); }
  }
  for (const [id, n] of nodes) if (id.startsWith("?")) n.label = `nothing sends “${id.slice(1)}”`;
  // Columns: longest path from a source (cycles broken by a visit limit).
  const incoming = new Map([...nodes.keys()].map((k) => [k, 0]));
  for (const e of edges) incoming.set(e.to, incoming.get(e.to) + 1);
  const queue = [...nodes.values()].filter((n) => incoming.get(n.id) === 0 || n.id === "level");
  queue.forEach((n) => (n.col = 0));
  for (let pass = 0; pass < nodes.size + 2; pass++) {
    let changed = false;
    for (const e of edges) {
      const a = nodes.get(e.from), b = nodes.get(e.to);
      const c = Math.max(a.col, 0) + 1;
      if (b.col < c && c < 12) { b.col = c; changed = true; }
    }
    if (!changed) break;
  }
  for (const n of nodes.values()) if (n.col < 0) n.col = 0;
  const cols = new Map();
  for (const n of nodes.values()) { if (!cols.has(n.col)) cols.set(n.col, []); cols.get(n.col).push(n); }
  const W = 150, H = 26, GX = 60, GY = 12;
  let maxRows = 0;
  for (const [c, list] of cols) { list.forEach((n, i) => { n.x = 8 + c * (W + GX); n.y = 8 + i * (H + GY); }); maxRows = Math.max(maxRows, list.length); }
  const width = 16 + Math.max(1, cols.size) * (W + GX), height = 16 + maxRows * (H + GY);
  const selSet = new Set(sel);
  const hot = (e) => selSet.has(e.from) || selSet.has(e.to);
  let svg = `<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, 900)}px;height:${height}px" xmlns="http://www.w3.org/2000/svg">
    <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8a96a6"/></marker></defs>`;
  for (const e of edges) {
    const a = nodes.get(e.from), b = nodes.get(e.to);
    const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2;
    const mx = (x1 + x2) / 2;
    const back = x2 <= x1;
    const d = back ? `M${x1},${y1} C${x1 + 40},${y1 - 40} ${x2 - 40},${y2 - 40} ${x2},${y2}` : `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
    svg += `<path class="edge${hot(e) ? " hot" : ""}" d="${d}" marker-end="url(#ah)"><title>${esc(e.signal)}: ${esc(e.field)}</title></path>`;
    if (hot(e) || edges.length < 40) svg += `<text class="elabel" x="${mx}" y="${(y1 + y2) / 2 - 3}" text-anchor="middle">${esc(e.signal)}</text>`;
  }
  for (const n of nodes.values()) {
    svg += `<g class="node${selSet.has(n.id) ? " sel" : ""}" data-id="${esc(n.id)}" style="cursor:pointer"><rect x="${n.x}" y="${n.y}" width="${W}" height="${H}" rx="4"/><text x="${n.x + 6}" y="${n.y + 17}">${esc(n.label.slice(0, 24))}</text><title>${esc(n.label)}</title></g>`;
  }
  svg += `</svg>`;
  const problems = g.problems.map((p) => `<div class="chk ${p.level === "warning" ? "warning" : "note"}" data-ids="${esc((p.ids ?? []).join(","))}">${esc(p.msg)}</div>`).join("");
  const list = Object.entries(g.signals).map(([name, s]) => `<div class="sig"><b>${esc(name)}</b>: ${s.senders.map((x) => esc(`${x.id}.${x.field}`)).join(", ") || '<span style="color:var(--warn)">nobody</span>'} → ${s.listeners.map((x) => esc(`${x.id}.${x.field}`)).join(", ") || '<span class="dim">nobody</span>'}</div>`).join("");
  el.innerHTML = (edges.length ? `<div style="overflow:auto">${svg}</div>` : `<p class="dim">No signals yet. Wire objects by giving a sender field (enter, kill, hit, output…) and a listener field (start, open, input…) the same name.</p>`) +
    (problems ? `<h4>Loose ends</h4>${problems}` : "") + (list ? `<h4>Signals</h4>${list}` : "");
  el.querySelectorAll(".node").forEach((n) => n.addEventListener("click", () => { const id = n.dataset.id; if (byId.has(id)) onSelect([id]); }));
  el.querySelectorAll(".chk[data-ids]").forEach((c) => c.addEventListener("click", () => { const ids = c.dataset.ids.split(",").filter((x) => byId.has(x)); if (ids.length) onSelect(ids); }));
}
