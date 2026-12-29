// The Missions page's list (menu.js draws it): catalog.js's three sections, each under its
// heading, numbered within it, each card naming its level's designer. Plain HTML from data,
// so web/test/catalog.test.mjs can check it without a browser.
import { TRAINING, MISSIONS, CLASSIC } from "./catalog.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * Missions' sections, in order: a heading, a line under it (or none) and the missions.
 * The 1996 missions are Juri Munkki's, as he made them; each card names its designer.
 */
export const MISSION_SECTIONS = [
  { title: "Training", note: "", ids: TRAINING },
  { title: "Missions", note: "", ids: MISSIONS },
  { title: "Classic Avara (1996)", note: "Juri Munkki's missions from Avara 1.0 (1996), kept as he made them.", ids: CLASSIC },
];

/**
 * The list, from `missions` (id -> { name, by }, the missions whose files are there): each
 * section with a mission there, under its heading. The first card is the default.
 */
export function missionsHtml(missions) {
  let first = true;
  return MISSION_SECTIONS.map(({ title, note, ids }) => {
    const there = ids.filter((id) => missions.has(id));
    if (!there.length) return "";
    const cards = there.map((id, i) => {
      const m = missions.get(id);
      const by = m.by ? `<small class="by">${esc(m.by)}</small>` : "";
      const html = `<button class="btn small" data-go="mission" data-id="${esc(id)}"${first ? " data-default" : ""}><span><i class="num">${i + 1}</i><span class="mname">${esc(m.name)}${by}</span></span></button>`;
      first = false;
      return html;
    }).join("");
    return `<h3>${esc(title)}</h3>${note ? `<p class="note snote">${esc(note)}</p>` : ""}${cards}`;
  }).join("");
}
