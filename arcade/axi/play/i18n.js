// Language.
//
// The strings themselves are not here. They are data, in i18n/<code>.json, one
// file per language, and tools/build_i18n.py turns them into web/strings.js --
// which it refuses to write while any translation is missing a key or is older
// than the English it was made from. What ships is what was actually
// translated, and a change to an English line breaks every language at once,
// on purpose.
//
// This file is the part that has to run in the browser: which language to
// show, and how to ask for a string.

import { S, LOCALES, NATIVE } from './strings.js?v=7ce8ad8feb';
export { LOCALES, NATIVE };

// Tags a browser may report that mean one of ours. Anything else falls back to
// its base language, and then to English.
const ALIAS = {
  'zh-cn': 'zh', 'zh-sg': 'zh', 'zh-hans': 'zh', 'zh-hans-cn': 'zh',
  'zh-tw': 'zh', 'zh-hk': 'zh', 'zh-hant': 'zh',   // until Traditional exists
  'pt': 'pt-br', 'pt-pt': 'pt-br',
  'in': 'id',                                      // the old tag for Indonesian
};

let current = 'en';

/** Which language to show, from the URL, then the last choice, then the browser. */
export function detect() {
  let saved = null;
  try { saved = localStorage.getItem('axi.lang'); } catch (e) { /* private mode */ }
  const asked = new URLSearchParams(location.search).get('lang');
  const browser = navigator.languages && navigator.languages.length
    ? navigator.languages : [navigator.language || 'en'];
  for (const tag of [asked, saved, ...browser]) {
    const hit = resolve(tag);
    if (hit) return hit;
  }
  return 'en';
}

/** A browser's language tag, narrowed to one we have. 'es-419' is Spanish. */
export function resolve(tag) {
  if (!tag) return null;
  const low = String(tag).toLowerCase().replace(/_/g, '-');
  if (S[low]) return low;
  if (ALIAS[low]) return ALIAS[low];
  const base = low.split('-')[0];
  if (S[base]) return base;
  if (ALIAS[base]) return ALIAS[base];
  return null;
}

export function setLocale(code) {
  current = S[code] ? code : 'en';
  try { localStorage.setItem('axi.lang', current); } catch (e) { /* private mode */ }
  document.documentElement.lang = current;
  return current;
}

export function locale() { return current; }

/** A string, with {name} placeholders filled in. English covers any gap. */
export function t(key, vars) {
  let s = (S[current] && S[current][key]) || S.en[key] || key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
