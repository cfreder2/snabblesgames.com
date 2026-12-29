// Text from a level (ids, types, names, notes, colours) goes into the page's HTML only
// through these: a level is data anyone can write, and the page holds a private link.

/** Text for HTML, in an element or a quoted attribute. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** A colour for a style attribute: #rgb or #rrggbb (with alpha), else a neutral grey. Never anything else in CSS. */
export const safeColor = (c) => (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(c ?? "")) ? String(c) : "#808080");
