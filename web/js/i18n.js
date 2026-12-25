// English and Swedish. The English text is the key; lang/sv.js holds the
// Swedish, so a missing translation shows English. A test reads the t() and
// N_() calls from the source: write their text as a plain quoted string.
import sv from './lang/sv.js';
export const LANGS = { en: 'English', sv: 'Svenska' };
const TEXTS = { sv }, listeners = []; let current = 'en';
/** Marks a text in a table; show it with t(text). */
export const N_ = (s) => s;
export const lang = () => current;
export const locale = () => (current === 'sv' ? 'sv-SE' : 'en-GB');
export const onLang = (fn) => listeners.push(fn);
export function t(text, params) { const s = TEXTS[current]?.[text] ?? text; return params ? s.replace(/\{(\w+)\}/g, (m, k) => params[k] ?? m) : s; }
/** The saved choice, else the browser's first language we have, else English. */
export const pickLang = (saved, prefs = navigator.languages || [navigator.language]) => [saved, ...prefs].map((l) => String(l || '').toLowerCase().split('-')[0]).find((l) => Object.hasOwn(LANGS, l)) || 'en';
export function setLang(code) { current = code; document.documentElement.lang = code; for (const f of listeners) f(code); }
