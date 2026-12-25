// Keyboard, mouse, gamepad and touch become the same few actions.
import * as settings from './settings.js';
import { navigate, topModal } from './ui.js';
let handler = null, capture = null, playing = false; const held = new Set(), edges = new Set(), stick = { x: 0, y: 0 }, touch = { x: 0, y: 0 };
export const last = { device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys' }; const devices = []; export const onDevice = (f) => devices.push(f); const use = (d) => { if (last.device !== d) { last.device = d; devices.forEach((f) => f(d)); } };
/** fn(action, event) -> handled. play: moves and cuts belong to the fight. */
export function setHandler(fn, play = false) { handler = fn; playing = play; edges.clear(); }
export const captureKey = () => new Promise((ok) => { capture = ok; });
export const isHeld = (a) => held.has(a);
/** What was pressed since the last call. */
export function take() { const s = new Set(edges); edges.clear(); return s; }
export function axis() { const k = { x: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), y: (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0) }; const x = k.x + stick.x + touch.x, y = k.y - stick.y - touch.y, l = Math.hypot(x, y); return l > 1 ? { x: x / l, y: y / l } : { x, y }; }
export function setTouch(x, y) { touch.x = x; touch.y = y; use('touch'); }
export function press(a) { use('touch'); held.add(a); edges.add(a); dispatch(a, null); } export function release(a) { held.delete(a); }
const NAV = ['left', 'right', 'up', 'down'], FIGHT = ['light', 'heavy', 'guard', 'dodge', 'special', 'swap', ...NAV];
function dispatch(a, e) {
  const m = topModal(); if (m) { if (a === 'menu' && m.dismissable) { m.close(); return true; } if (NAV.includes(a)) { const f = document.activeElement; if (e && f?.type === 'range' && (a === 'left' || a === 'right')) return false; navigate(a, m.el); return true; } if ((a === 'confirm' || (a === 'light' && !e)) && m.el.contains(document.activeElement)) { document.activeElement.click(); return true; } return a === 'confirm'; }
  return handler ? handler(a, e) === true : false;
}
const typing = (t) => t && ((t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(t.type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
addEventListener('keydown', (e) => {
  if (capture) { e.preventDefault(); const c = capture; capture = null; c(e.code === 'Escape' ? null : e.code); return; } if (e.target.closest?.('#lang-flags')) return; if (typing(e.target) && e.code !== 'Escape' && e.code !== 'Enter') return; if (e.ctrlKey || e.metaKey || e.altKey) return; use('keys');
  const acts = settings.keyMap().get(e.code) || []; const fresh = !e.repeat; for (const a of acts) { held.add(a); if (fresh) edges.add(a); } const inMenu = !playing || topModal(); for (const a of acts) { if (inMenu && FIGHT.includes(a) && !NAV.includes(a)) continue; if (playing && !topModal() && e.repeat) { e.preventDefault(); return; } if (dispatch(a, e)) { e.preventDefault(); return; } } if (playing && !topModal() && acts.length) e.preventDefault();
}, true);
addEventListener('keyup', (e) => { for (const a of settings.keyMap().get(e.code) || []) held.delete(a); }, true); addEventListener('blur', () => held.clear());
// the mouse on the field: left cuts, right guards, middle is a heavy cut
const BTN = ['light', 'heavy', 'guard']; const field = (e) => playing && !topModal() && settings.get().mouse && e.pointerType === 'mouse' && e.target.closest?.('canvas, #hud') && !e.target.closest('button');
addEventListener('pointerdown', (e) => { if (field(e)) { use('keys'); const a = BTN[e.button]; if (a) { held.add(a); edges.add(a); e.preventDefault(); dispatch(a, e); } } }); addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && BTN[e.button]) held.delete(BTN[e.button]); }); addEventListener('contextmenu', (e) => { if (playing) e.preventDefault(); });
// gamepads: X/Y cut, right shoulder guards, B dodges, A confirms
const PLAY = { 0: 'dodge', 1: 'special', 2: 'light', 3: 'heavy', 4: 'swap', 5: 'guard', 6: 'special', 7: 'guard', 8: 'camera', 9: 'menu', 11: 'swap', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }, MENU = { 0: 'confirm', 1: 'menu', 3: 'help', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }; const was = {}, again = {}; export const look = { x: 0 };
export function rumble(k, ms = 90) { for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * .7 }).catch(() => {}); }
function poll(t) {
  let sx = 0, sy = 0, lx = 0; for (const p of navigator.getGamepads?.() || []) {
    if (!p?.connected) continue; const dz = (v) => (Math.abs(v) < .2 ? 0 : (v - Math.sign(v) * .2) / .8), ax = p.axes || []; sx += dz(ax[0] || 0); sy += dz(ax[1] || 0); lx += dz(ax[2] || 0); const menu = !playing || topModal(), map = menu ? MENU : PLAY; const st = { 12: ax[1] < -.6, 13: ax[1] > .6, 14: ax[0] < -.6, 15: ax[0] > .6 };
    for (let i = 0; i < 16; i++) { const b = p.buttons[i], down = !!(b && (b.pressed || b.value > .5)) || (menu && st[i]), k = `${p.index}:${i}`, a = map[i]; if (down && !was[k]) { use('pad'); if (a) { held.add(a); edges.add(a); dispatch(a, null); was[`${k}a`] = a; } again[k] = t + 380; } else if (!down && was[k]) held.delete(was[`${k}a`]); else if (down && menu && i > 11 && t > again[k]) { dispatch(a, null); again[k] = t + 120; } was[k] = down; } if (sx || sy) use('pad');
  } stick.x = playing ? sx : 0; stick.y = playing ? sy : 0; look.x = lx; requestAnimationFrame(poll);
}
requestAnimationFrame(poll);
