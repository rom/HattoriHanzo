// Dragons, the giant and the eight headed serpent: creatures that are more
// than a fighter with a sword. They move by script, mark the ground where they
// will strike, and can only be cut while some part of them is within reach.
import { clamp, lerp, smooth, wrap } from './rng.js';
const D = Math.hypot, go = (e, s, extra) => { e.state = s; e.t = 0; Object.assign(e, extra); };

export function spawnBoss(f, e, i, n) {
  e.hx = e.x; e.hz = e.z; e.hy = 6; e.pitch = 0; e.jaw = 0.1; e.reach = false; e.spot = { x: e.x, z: e.z, r: e.r }; e.phase = 1; e.boss = true;
  if (e.def.boss === 'orochi') { const a = (i / (n - 1) - 0.5) * 2.1; e.idx = i; e.home = { x: Math.sin(a) * 6.8, z: -(f.R * 0.55) - Math.cos(a) * 2.2, y: 4.6 + (i % 2) * 1.5 }; Object.assign(e, { hx: e.home.x, hz: e.home.z, hy: e.home.y }); go(e, 'sway', { wait: 1.5 + i * 0.7 }); }
  else if (e.def.boss === 'giant') { e.x = e.hx = 0; e.z = e.hz = -f.R * 0.62; e.face = 0; go(e, 'loom', { wait: 1.6 }); } else { e.hx = 0; e.hz = -f.R; go(e, 'circle', { wait: 2.2, ang: Math.PI }); }
  if (e.def.boss !== 'giant') { e.x = e.hx; e.y = e.hy; e.z = e.hz; } // the opening film finds the head where it is
}
const pick = (f, e) => f.nearest(e, 99) || f.player;
/** Hurts everybody of the other side inside a shape. */
function hurt(f, e, test, dmg, o = {}) { for (const p of f.all) if (p.team !== e.team && p.alive && !e.hits.has(p.id) && test(p)) { e.hits.add(p.id); f.strike(e, p, { name: 'boss', dmg, pos: 40, push: 7, unb: true, ...o }); } }
const cone = (e, r, arc) => (p) => { const dx = p.x - e.hx, dz = p.z - e.hz; return D(dx, dz) < r && Math.abs(wrap(Math.atan2(dx, dz) - e.face)) < arc; };

export function stepBoss(f, e, dt) {
  e.t += dt; e.hurtT = Math.max(0, (e.hurtT || 0) - dt); const q = f.diff, p = pick(f, e), rage = e.hp < e.max * 0.5; if (rage && e.phase === 1) { e.phase = 2; f.ev('rage', { id: e.id, x: e.hx, z: e.hz }); f.ev('roar', { id: e.id, x: e.hx, z: e.hz }); }
  const pace = q.pace * e.def.speed * (rage ? 1.18 : 1);
  if (!p) return;
  if (e.def.boss === 'orochi') orochi(f, e, dt, p, pace); else if (e.def.boss === 'giant') giant(f, e, dt, p, pace); else dragon(f, e, dt, p, pace);
  e.spot.x = e.spotX ?? e.hx; e.spot.z = e.spotZ ?? e.hz; if (e.def.boss !== 'giant') { e.x = e.hx; e.z = e.hz; } e.y = e.hy;
}
function toward(e, x, y, z, sp, dt) { const dx = x - e.hx, dy = y - e.hy, dz = z - e.hz, d = D(dx, dy, dz) || 1, s = Math.min(d, sp * dt); e.hx += (dx / d) * s; e.hy += (dy / d) * s; e.hz += (dz / d) * s; e.pitch += (clamp(Math.atan2(dy, D(dx, dz)), -0.9, 0.9) - e.pitch) * Math.min(1, dt * 4); return d; }
const turn = (e, a, sp, dt) => { e.face = wrap(e.face + clamp(wrap(a - e.face), -sp * dt, sp * dt)); };

function dragon(f, e, dt, p, pace) {
  const aim = Math.atan2(p.x - e.hx, p.z - e.hz), dist = D(p.x - e.hx, p.z - e.hz), bolt = e.def.breath === 'bolt';
  switch (e.state) {
    case 'circle': { // high above the field
      e.reach = false; e.ang += dt * 0.75 * pace; const R = f.R * 1.05; turn(e, Math.atan2(Math.sin(e.ang + .3) * R - e.hx, Math.cos(e.ang + .3) * R - e.hz), 2.4, dt); toward(e, Math.sin(e.ang) * R, 4.6 + Math.sin(e.ang * 2.2) * 1.2, Math.cos(e.ang) * R, 9 * pace, dt); e.jaw += (0.08 - e.jaw) * dt * 4;
      if (e.t > e.wait / pace) { const roll = f.r(); if (roll < 0.34) { const a = aim; go(e, 'mark', { a, dive: { x: p.x + Math.sin(a) * 9, z: p.z + Math.cos(a) * 9 } }); f.mark(e, 'lane', e.hx, e.hz, 1.5, 0.85 / pace, a, dist + 9); } else if (bolt && roll < 0.62) go(e, 'storm', { n: e.phase === 2 ? 7 : 4, k: 0 }); else go(e, 'land', { tx: p.x - Math.sin(aim) * 3.4, tz: p.z - Math.cos(aim) * 3.4 }); }
      break; }
    case 'mark': turn(e, e.a, 5, dt); e.jaw = 0.5; if (e.t > 0.85 / pace) { go(e, 'dive', {}); e.hits = new Set(); f.ev('gust', { x: e.hx, z: e.hz }); } break;
    case 'dive': { const d = toward(e, e.dive.x, e.t < .7 ? 1.25 : 4, e.dive.z, 17 * pace, dt); turn(e, Math.atan2(e.dive.x - e.hx, e.dive.z - e.hz), 6, dt); if (e.hy < 2.6) hurt(f, e, (q) => D(q.x - e.hx, q.z - e.hz) < 1.55, 22); if (d < 1 || e.t > 2.4) go(e, 'circle', { ang: Math.atan2(e.hx, e.hz), wait: 1.6 }); break; }
    case 'storm': { // lightning, one after the other, where you stand
      toward(e, 0, 7.5, -f.R * .7, 8, dt); turn(e, aim, 3, dt); e.jaw = .7; if (e.k < e.n && e.t > e.k * .42 / pace) { e.k++; const x = p.x + p.vx * .35 + f.r.range(-1, 1) * (e.k % 2), z = p.z + p.vz * .35 + f.r.range(-1, 1) * (e.k % 2); f.mark(e, 'circle', x, z, 1.7, .95 / pace, 0, 0, () => { e.hits = new Set(); hurt(f, e, (q) => D(q.x - x, q.z - z) < 1.8, 20); f.ev('bolt', { x, z }); }); } if (e.t > (e.n * .42 + 1.4) / pace) go(e, 'land', { tx: p.x - Math.sin(aim) * 3.4, tz: p.z - Math.cos(aim) * 3.4 }); break; }
    case 'land': { const d = toward(e, e.tx, 1.35, e.tz, 9 * pace, dt); turn(e, aim, 4, dt); e.jaw = .3; if (d < .4 || e.t > 2.6) { go(e, 'prowl', { left: e.phase === 2 ? 4 : 3, wait: .55 }); f.ev('land', { x: e.hx, z: e.hz }); } break; }
    case 'prowl': { // on the ground, within reach
      e.reach = true; turn(e, aim, 1.8 * pace, dt); const want = 3.0; toward(e, p.x - Math.sin(e.face) * want, 1.25 + Math.sin(e.t * 3) * .12, p.z - Math.cos(e.face) * want, 2.6 * pace, dt); e.jaw += (.15 + .1 * Math.sin(e.t * 5) - e.jaw) * dt * 5;
      if (e.t > e.wait) { if (e.left-- <= 0) { go(e, 'rise', {}); break; } const roll = f.r(); e.hits = new Set(); if (dist < 4.6 && roll < .5) { go(e, 'biteUp', { a: e.face }); f.mark(e, 'cone', e.hx, e.hz, 4.4, .62 / pace, e.face, .5); } else { go(e, 'inhale', { a0: e.face }); f.mark(e, 'cone', e.hx, e.hz, 9.5, .95 / pace, e.face, .62); } }
      break; }
    case 'biteUp': toward(e, e.hx - Math.sin(e.a) * .5, 2.2, e.hz - Math.cos(e.a) * .5, 1.2, dt); e.jaw += (.95 - e.jaw) * dt * 9; if (e.t > .62 / pace) { go(e, 'bite', { a: e.a, bx: e.hx, bz: e.hz }); f.ev('roarS', { id: e.id, x: e.hx, z: e.hz }); } break;
    case 'bite': { const k = smooth(0, .16, e.t); e.hx = e.bx + Math.sin(e.a) * 3.4 * k; e.hz = e.bz + Math.cos(e.a) * 3.4 * k; e.hy = lerp(2.2, 1.0, k); if (e.t < .2) hurt(f, e, (q) => D(q.x - e.hx, q.z - e.hz) < 1.5, 24); if (e.t > .13) e.jaw = Math.max(0, e.jaw - dt * 12); if (e.t > .22) { f.ev('snap', { x: e.hx, z: e.hz }); go(e, 'open', { wait: 1.25 / pace }); } break; }
    case 'inhale': e.reach = true; toward(e, e.hx, 1.9, e.hz, 1.4, dt); e.jaw += (.5 - e.jaw) * dt * 6; e.glow = smooth(0, .9, e.t); if (e.t > .95 / pace) { go(e, 'breath', {}); f.ev('breath', { id: e.id, bolt }); } break;
    case 'breath': { e.reach = false; e.jaw = .9; e.face = e.a0 + Math.sin(e.t * 2.6) * .35; e.breathing = true; for (const [id, t] of e.tick || []) if (e.t - t > .28) e.hits.delete(id); if (!e.tick) e.tick = new Map(); const n0 = e.hits.size; hurt(f, e, cone(e, 9.2 * smooth(0, .3, e.t), .42), 9, { pos: 14, push: 2, fire: !bolt, name: 'breath' }); if (e.hits.size > n0) for (const id of e.hits) if (!e.tick.has(id) || e.t - e.tick.get(id) > .28) e.tick.set(id, e.t); if (e.t > 1.35) { e.breathing = false; e.glow = 0; e.tick = null; go(e, 'open', { wait: 1.5 / pace }); } break; }
    case 'open': e.reach = true; e.jaw += (.12 - e.jaw) * dt * 5; toward(e, e.hx, 1.05, e.hz, 1.5, dt); if (e.t > e.wait) go(e, 'prowl', { left: e.left ?? 2, wait: .6 / pace }); break;
    case 'broken': e.reach = true; e.breathing = false; e.glow = 0; toward(e, e.hx, .55, e.hz, 4, dt); e.jaw = .35 + .1 * Math.sin(e.t * 7); if (e.t > 3.4) { e.post = 0; go(e, 'rise', {}); } break;
    case 'rise': e.reach = false; toward(e, e.hx * 1.3, 6.5, e.hz * 1.3 - 2, 8, dt); if (e.t > 1.1) go(e, 'circle', { ang: Math.atan2(e.hx, e.hz), wait: 2.2 }); break;
  }
  const lim = e.state === 'circle' || e.state === 'rise' || e.state === 'dive' ? f.R * 1.5 : f.R; const d = D(e.hx, e.hz); if (d > lim) { e.hx *= lim / d; e.hz *= lim / d; }
}

function giant(f, e, dt, p, pace) {
  const a = Math.atan2(p.x - e.x, p.z - e.z); e.hy = 0; e.spotX = e.handX ?? e.x; e.spotZ = e.handZ ?? e.z; e.spot.r = 1.0; e.jaw = .15 + .1 * Math.sin(e.t * 2);
  switch (e.state) {
    case 'loom': { e.reach = false; e.handX = undefined; turn(e, a, .7 * pace, dt); const want = clamp(D(p.x - e.x, p.z - e.z) - 4.6, -1, 1); e.x += Math.sin(a) * want * .8 * dt * pace; e.z += Math.cos(a) * want * .8 * dt * pace; const lim = f.R * .75, d = D(e.x, e.z); if (d > lim) { e.x *= lim / d; e.z *= lim / d; } e.walking = Math.abs(want) > .3; if (e.t > e.wait / pace) { e.hits = new Set(); const x = f.r(); if (x < .5) { e.side = f.r.chance(.5) ? 1 : -1; const ddx = p.x + p.vx * .3 - e.x, ddz = p.z + p.vz * .3 - e.z, dl = Math.min(6.4, D(ddx, ddz)) / (D(ddx, ddz) || 1), tx = e.x + ddx * dl, tz = e.z + ddz * dl; go(e, 'slamUp', { tx, tz }); f.mark(e, 'circle', tx, tz, 2.4, 1.05 / pace); } else if (x < .78) { e.side = f.r.chance(.5) ? 1 : -1; go(e, 'sweepUp', { a: e.face }); f.mark(e, 'cone', e.x, e.z, 7.4, 1.1 / pace, e.face, 1.15); } else { go(e, 'rattle', {}); f.ev('roar', { id: e.id, x: e.x, z: e.z }); } } break; }
    case 'slamUp': turn(e, Math.atan2(e.tx - e.x, e.tz - e.z), 1.2, dt); if (e.t > 1.05 / pace) { go(e, 'slam', { handX: e.tx, handZ: e.tz }); hurt(f, e, (q) => D(q.x - e.tx, q.z - e.tz) < 2.4, 30); f.ev('slam', { x: e.tx, z: e.tz, r: 2.4 }); if (e.phase === 2) f.mark(e, 'circle', e.tx, e.tz, 5, .55, 0, 0, () => { e.hits = new Set(); hurt(f, e, (q) => { const d = D(q.x - e.tx, q.z - e.tz); return d > 2.6 && d < 5; }, 14); f.ev('slam', { x: e.tx, z: e.tz, r: 5 }); }); } break;
    case 'slam': e.reach = true; if (e.t > 2.1 / pace) { e.handX = undefined; go(e, 'loom', { wait: .9 }); } break; // the hand lies on the ground
    case 'sweepUp': if (e.t > 1.1 / pace) go(e, 'sweep', {}); break;
    case 'sweep': { const k = smooth(0, .45, e.t), s = (e.side > 0 ? 1 : -1) * lerp(1.2, -1.2, k), A = e.a + s; e.handX = e.x + Math.sin(A) * 5; e.handZ = e.z + Math.cos(A) * 5; if (e.t < .5) hurt(f, e, (q) => { const d = D(q.x - e.x, q.z - e.z), w = Math.abs(wrap(Math.atan2(q.x - e.x, q.z - e.z) - A)); return d < 7.2 && w < .35; }, 24); e.reach = e.t > .5; if (e.t > 1.7 / pace) { e.handX = undefined; go(e, 'loom', { wait: 1.0 }); } break; }
    case 'rattle': { const n = e.phase === 2 ? 8 : 5; if (e.t > .5 && !e.did) { e.did = true; for (let i = 0; i < n; i++) { const x = i ? f.r.range(-1, 1) * f.R * .7 : p.x, z = i ? f.r.range(-1, 1) * f.R * .7 : p.z; f.mark(e, 'circle', x, z, 1.5, 1.1 + i * .12, 0, 0, () => { e.hits = new Set(); hurt(f, e, (q) => D(q.x - x, q.z - z) < 1.55, 16); f.ev('bones', { x, z }); }); } } if (e.t > 2.2) { e.did = false; go(e, 'loom', { wait: 1 }); } break; }
    case 'broken': { e.reach = true; const x = e.x + Math.sin(e.face) * 4.2, z = e.z + Math.cos(e.face) * 4.2; e.handX = x; e.handZ = z; e.spot.r = 1.5; if (e.t > 4) { e.post = 0; e.handX = undefined; go(e, 'loom', { wait: 1 }); } break; } // on its knees, skull on the ground
  }
}

function orochi(f, e, dt, p, pace) {
  const busy = f.all.filter((o) => o.alive && o.def.boss === 'orochi' && !['sway', 'stuck', 'rise'].includes(o.state)).length, left = f.all.filter((o) => o.alive && o.def.boss === 'orochi').length, most = left > 5 ? 1 : left > 2 ? 2 : 2, h = e.home, w = f.time + e.idx * 1.7;
  const aim = Math.atan2(p.x - e.hx, p.z - e.hz);
  switch (e.state) {
    case 'sway': e.reach = false; toward(e, h.x + Math.sin(w * .7) * 1.1, h.y + Math.sin(w * 1.1) * .6, h.z + Math.cos(w * .8) * .8, 6, dt); turn(e, aim, 2.4, dt); e.pitch += (-.45 - e.pitch) * dt * 3; e.jaw += (.1 + .1 * Math.max(0, Math.sin(w * 1.9)) - e.jaw) * dt * 4;
      if (e.t > e.wait / pace && busy < most) { e.hits = new Set(); if (f.r.chance(.66)) { const x = clamp(p.x + p.vx * .3, -f.R, f.R), z = clamp(p.z + p.vz * .3, -f.R * .5, f.R); go(e, 'aim', { tx: x, tz: z }); f.mark(e, 'circle', x, z, 1.9, 1.0 / pace); } else { go(e, 'inhale', { a0: aim }); f.mark(e, 'cone', e.hx, e.hz, 13, 1.15 / pace, aim, .3); f.ev('inhale', { id: e.id }); } } break;
    case 'aim': turn(e, Math.atan2(e.tx - e.hx, e.tz - e.hz), 5, dt); toward(e, h.x * .9, h.y + 1.2, h.z - .4, 3, dt); e.jaw += (.9 - e.jaw) * dt * 6; if (e.t > 1.0 / pace) { go(e, 'strike', { sx: e.hx, sy: e.hy, sz: e.hz }); f.ev('roarS', { id: e.id, x: e.hx, z: e.hz }); } break;
    case 'strike': { const k = smooth(0, .2, e.t); e.hx = lerp(e.sx, e.tx, k); e.hy = lerp(e.sy, .75, k); e.hz = lerp(e.sz, e.tz, k); e.pitch = lerp(-.8, -.15, k); if (e.t > .2) { hurt(f, e, (q) => D(q.x - e.tx, q.z - e.tz) < 1.95, 24); f.ev('slam', { x: e.tx, z: e.tz, r: 1.9 }); go(e, 'stuck', { wait: 2.5 / pace }); } break; }
    case 'stuck': e.reach = true; e.hy = .72 + .05 * Math.sin(e.t * 9); e.jaw = .3 + .15 * Math.sin(e.t * 11); e.pitch = -.05; if (e.t > e.wait) go(e, 'rise', {}); break;
    case 'inhale': turn(e, e.a0, 3, dt); toward(e, h.x * .8, 2.6, h.z + .8, 4, dt); e.pitch += (-.18 - e.pitch) * dt * 5; e.jaw += (.7 - e.jaw) * dt * 6; e.glow = smooth(0, 1, e.t); if (e.t > 1.15 / pace) { go(e, 'breath', {}); f.ev('breath', { id: e.id }); } break;
    case 'breath': e.breathing = true; e.jaw = .95; e.face = e.a0 + Math.sin(e.t * 3) * .16; hurt(f, e, cone(e, 13 * smooth(0, .4, e.t), .26), 20, { fire: true, name: 'breath' }); if (e.t > 1.1) { e.breathing = false; e.glow = 0; go(e, 'rise', {}); } break;
    case 'rise': e.reach = false; if (toward(e, h.x, h.y, h.z, 7, dt) < .5 || e.t > 1.5) go(e, 'sway', { wait: f.r.range(1.2, 3.4) * f.diff.wait }); break;
    default: go(e, 'rise', {});
  }
}
