// Where a level comes from, by the name the game is given (?level=, and in a match the
// lobby's `level`):
//   coldstorage, gullet, …        one of the game's own levels: levels/<name>.json
//   c-<object id>                 a published community level: the relay's /c/<id>/ (its
//                                 frozen copy, relay/levels.js)
//   s-<object id>-<secret>        a level hosted for friends before it's published: the
//                                 relay's /level/<id>.<secret>/ (a "share" link: the copy
//                                 made when it was shared)
// Every form is letters, digits, - and _, so it passes through URLs and the lobby as is.
// The relay is ?api= when given (local testing), else the deployed one (levellink.js).
import { linkApi } from "./levellink.js";

export const levelsApi = linkApi;

/** { name, kind: "bundled" | "community" | "shared", url (the level's JSON), id (community/shared: the object id) }. */
export function levelSource(raw, fallback = "coldstorage") {
  const name = String(raw ?? "").replace(/[^\w-]/g, "") || fallback;
  let m;
  if ((m = /^c-([0-9a-f]{64})$/.exec(name))) return { name, kind: "community", id: m[1], url: new URL(`${linkApi}/c/${m[1]}/level.json`) };
  if ((m = /^s-([0-9a-f]{64})-([\w-]{16,64})$/.exec(name))) return { name, kind: "shared", id: m[1], url: new URL(`${linkApi}/level/${m[1]}.${m[2]}/level.json`) };
  return { name, kind: "bundled", id: null, url: new URL(`../levels/${name}.json`, import.meta.url) };
}

/** Whether a level name is a community level (published or shared), never one of the game's own. */
export const isCommunity = (name) => /^[cs]-[0-9a-f]{64}/.test(String(name ?? ""));

/** A published level's picture. */
export const pictureUrl = (id) => `${linkApi}/c/${id}/picture.jpg`;
