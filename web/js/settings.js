// What the player has chosen, kept in localStorage.
import { N_, t } from './i18n.js';
const KEY = 'hattorihanzo.settings.v1';
/** Actions and their first keys (KeyboardEvent.code). */
export const ACTIONS = [
  { id: 'up', label: N_('Forward / menus: up'), group: N_('Movement'), keys: ['KeyW', 'ArrowUp'] }, { id: 'down', label: N_('Back / menus: down'), group: N_('Movement'), keys: ['KeyS', 'ArrowDown'] }, { id: 'left', label: N_('Left'), group: N_('Movement'), keys: ['KeyA', 'ArrowLeft'] }, { id: 'right', label: N_('Right'), group: N_('Movement'), keys: ['KeyD', 'ArrowRight'] },
  { id: 'light', label: N_('Quick cut (repeat for a combo)'), group: N_('Fighting'), keys: ['KeyJ', 'Space'], kanji: '斬' }, { id: 'heavy', label: N_('Heavy cut'), group: N_('Fighting'), keys: ['KeyK'], kanji: '剛' }, { id: 'guard', label: N_('Guard (hold) / parry (just in time)'), group: N_('Fighting'), keys: ['KeyL', 'ShiftRight'], kanji: '守' }, { id: 'dodge', label: N_('Dodge'), group: N_('Fighting'), keys: ['ShiftLeft', 'KeyI'], kanji: '避' }, { id: 'special', label: N_('Secret technique (when the spirit is full)'), group: N_('Fighting'), keys: ['KeyU'], kanji: '奥' }, { id: 'swap', label: N_('Next opponent'), group: N_('Fighting'), keys: ['Tab', 'KeyO'], kanji: '的' },
  { id: 'ring0', label: N_('Mind game: Earth'), group: N_('Mind game'), keys: ['Digit1', 'Numpad1'] }, { id: 'ring1', label: N_('Mind game: Water'), group: N_('Mind game'), keys: ['Digit2', 'Numpad2'] }, { id: 'ring2', label: N_('Mind game: Fire'), group: N_('Mind game'), keys: ['Digit3', 'Numpad3'] }, { id: 'ring3', label: N_('Mind game: Wind'), group: N_('Mind game'), keys: ['Digit4', 'Numpad4'] }, { id: 'ring4', label: N_('Mind game: Void'), group: N_('Mind game'), keys: ['Digit5', 'Numpad5'] },
  { id: 'camera', label: N_('Next 3D view'), group: N_('Other'), keys: ['KeyC', 'KeyV'] }, { id: 'turnl', label: N_('Turn the camera left'), group: N_('Other'), keys: ['KeyQ'] }, { id: 'turnr', label: N_('Turn the camera right'), group: N_('Other'), keys: ['KeyE'] }, { id: 'confirm', label: N_('Confirm / skip the film'), group: N_('Other'), keys: ['Enter'] }, { id: 'menu', label: N_('Pause / back'), group: N_('Other'), keys: ['Escape', 'KeyP'] }, { id: 'help', label: N_('Help'), group: N_('Other'), keys: ['KeyH', 'F1'] }, { id: 'music', label: N_('Music on/off'), group: N_('Other'), keys: ['KeyM'] }, { id: 'fullscreen', label: N_('Full screen'), group: N_('Other'), keys: ['KeyF'] },
];
export const THEMES = [['lacquer', N_('Red lacquer'), '#c8102e', '#e2b04a'], ['indigo', N_('Indigo'), '#3f6fd8', '#dfe6f5'], ['jade', N_('Jade'), '#2fa27a', '#e8dfa8'], ['sakura', N_('Cherry blossom'), '#e0669a', '#ffe0ea'], ['sumi', N_('Ink'), '#b8b2a4', '#f2ede0'], ['snow', N_('Snow (light)'), '#b3202a', '#33405a'], ['gold', N_('Gold leaf'), '#d29a22', '#fff0c0'], ['contrast', N_('High contrast'), '#ffe000', '#ffffff']];
export const ARMOURS = [['', N_('Hanzo (black and crimson)'), '#8e1220'], ['red', N_('Red'), '#b01818'], ['blue', N_('Blue'), '#1e3f8c'], ['green', N_('Green'), '#1f6a45'], ['white', N_('White'), '#d9d4c6'], ['purple', N_('Purple'), '#5a2a86'], ['gold', N_('Gold'), '#dcb24c'], ['orange', N_('Orange'), '#c4581a'], ['black', N_('Black'), '#26262c']];
export const QUALITIES = [['', N_('Automatic')], ['low', N_('Low')], ['medium', N_('Medium')], ['high', N_('High')], ['ultra', N_('Ultra (4K)')]];
export const CAMERAS = [['chase', N_('Behind')], ['side', N_('From the side')], ['top', N_('From above')], ['first', N_('Own eyes')]];
export const BLOODS = [['red', N_('Blood')], ['ink', N_('Ink')], ['petals', N_('Petals')], ['off', N_('Off')]];
export function defaults() {
  const keys = {}; for (const a of ACTIONS) keys[a.id] = [...a.keys];
  return { name: '', lang: '', difficulty: 'normal', keys, theme: 'lacquer', armour: '', quality: '', scale: 1, camera: 'chase', blood: 'red', shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, bloom: true, brightness: 1, films: true, hints: true, assist: false, mouse: true, touch: 'auto', touchSize: 1, leftHanded: false, largeText: false, music: .55, sfx: .85, muted: false, seen: {} };
}
let state = load(); const listeners = new Set();
function raw() { try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && typeof r === 'object' ? r : {}; } catch { return {}; } }
function load() { const d = defaults(), r = raw(), s = { ...d, ...r, keys: { ...d.keys, ...(r.keys || {}) } }; for (const a of ACTIONS) if (!Array.isArray(s.keys[a.id])) s.keys[a.id] = [...a.keys]; return s; }
export const get = () => state;
/** Has the player (or the arcade) saved this field? */
export const has = (f) => f in raw();
/** Defaults of the server, for what the player has not chosen. */
export function adopt(d) { for (const [k, v] of Object.entries(d || {})) if (k in state && v !== '' && !has(k)) state[k] = v; }
export function set(patch) { state = { ...state, ...patch }; try { localStorage.setItem(KEY, JSON.stringify({ ...raw(), ...patch })); } catch { /* private mode */ } for (const f of listeners) f(state, patch); }
export const onChange = (f) => listeners.add(f);
export const resetKeys = () => set({ keys: defaults().keys });
export function keyMap() { const m = new Map(); for (const [id, codes] of Object.entries(state.keys)) for (const c of codes) m.set(c, [...(m.get(c) || []), id]); return m; }
export function keyName(code) {
  if (!code) return '—'; const n = { Space: t('Space'), Enter: 'Enter', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: t('Left Shift'), ShiftRight: t('Right Shift'), ControlLeft: t('Left Ctrl'), ControlRight: t('Right Ctrl'), Backspace: '⌫', Tab: 'Tab', Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=' }; if (n[code]) return n[code];
  let m = /^Key([A-Z])$/.exec(code) || /^Digit(\d)$/.exec(code); if (m) return m[1]; m = /^Numpad(.+)$/.exec(code); return m ? `Num ${m[1]}` : code;
}
