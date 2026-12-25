// Film sequences: small plays with their own actors, and the camera work at
// the beginning and the end of every chapter.
import * as T from '../vendor/three.js';
import { N_ } from './i18n.js';
import { MOVES, WEAPONS } from './core/moves.js';
import { DT } from './core/fight.js';
const V = (a) => new T.Vector3(...a), ease = (t) => t * t * (3 - 2 * t);

/** A stage with actors; to the World it looks like a fight. */
export class Scene {
  constructor(def) {
    this.def = def; this.level = { n: 0, mode: 'film', place: def.place, sky: def.sky, storm: def.storm, music: def.music }; Object.assign(this, { all: [], events: [], marks: [], shots: [], over: null, slow: 0, freeze: 0, R: 10, foe: null, time: 0, film: true });
    def.actors.forEach((a, i) => { const e = { id: i + 1, kind: 'actor', isPlayer: !i, team: a.team || 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, face: 0, state: 'free', t: 0, ph: 0, alive: true, hp: 100, max: 100, ki: 0, guard: 0, hurtT: 0, weapon: a.weapon || 'none', w: WEAPONS[a.weapon || 'none'], stance: a.stance, def: { cast: a.cast, scale: a.scale || 1, rig: a.rig, monster: a.rig ? 1 : 0, pal: a.pal }, ...a }; if (a.boss) { e.def.boss = a.boss; Object.assign(e, { hx: a.x, hy: a.y, hz: a.z, pitch: 0, jaw: 0, idx: 0, home: { x: a.x, z: a.z }, state: 'prowl' }); } this.all.push(e); }); this.player = this.all[0]; for (const e of this.all) e.q = [...(e.do || [])];
  }
  step() {
    this.time += DT; for (const e of this.all) { e.t += DT; e.x += e.vx * DT; e.z += e.vz * DT; while (e.q.length && this.time >= e.q[0][0]) { const o = e.q.shift()[1]; if (o.move) { e.move = MOVES[o.move]; e.state = 'attack'; e.t = 0; e.ph = 0; this.events.push({ type: 'begin', id: e.id }); } Object.assign(e, { ...o, move: o.move ? e.move : e.move }); if (o.ev) this.events.push({ id: e.id, x: e.x, z: e.z, y: 1.3, ...o.ev }); }
      if (e.state === 'attack' && e.move) { const m = e.move, d = e.t, was = e.ph; e.ph = d < m.w ? d / m.w : d < m.w + m.a ? 1 + (d - m.w) / m.a : 2 + (d - m.w - m.a) / m.r; if (was < 1 && e.ph >= 1) this.events.push({ type: 'swing', id: e.id, x: e.x, z: e.z, snd: m.snd }); if (e.ph >= 3) { e.state = 'free'; e.t = 0; } } if (e.def.boss) { e.hx = e.x; e.hy = e.y; e.hz = e.z; if (e.jawTo !== undefined) e.jaw += (e.jawTo - e.jaw) * .06; } }
  }
}
/** Moves the camera along a list of shots {d, from, to, at, at2, fov, fov2, text}. */
export class Reel {
  constructor(shots) { this.shots = shots; this.i = 0; this.t = 0; this.done = false; }
  get now() { return this.shots[Math.min(this.i, this.shots.length - 1)]; }
  update(dt) { this.t += dt; if (this.t >= this.now.d) { if (this.i < this.shots.length - 1) { this.t -= this.now.d; this.i++; } else this.done = true; } const s = this.now, k = s.linear ? Math.min(1, this.t / s.d) : ease(Math.min(1, this.t / s.d)), from = s.from, to = s.to || from, at = s.at, at2 = s.at2 || at; return { pos: V(from).lerp(V(to), k), at: V(at).lerp(V(at2), k), fov: s.fov ? s.fov + ((s.fov2 ?? s.fov) - s.fov) * k : 38, text: s.text, fade: s.cut === false ? 0 : Math.max(0, 1 - this.t / .45) * (this.i === 0 ? 1 : .55) }; }
}

const hanzo = (o) => ({ cast: 'hanzo', weapon: 'katana', stance: 'relaxed', calm: true, ...o });
/** Behind the title. */
export const TITLES = [
  { place: 'shore', sky: 'sunset', music: 'title', actors: [hanzo({ x: 0, z: 0, face: .55, stance: 'chudan', calm: false })], shots: [{ d: 26, linear: 1, from: [2.6, 1.15, 3.6], to: [-2.0, 1.5, 3.7], at: [-.75, 1.15, 0], at2: [.75, 1.2, 0], fov: 38 }, { d: 20, linear: 1, from: [1.7, 1.7, 1.9], to: [2.6, 1.2, 1.0], at: [.55, 1.45, 0], fov: 32 }] },
  { place: 'snow', sky: 'overcast', music: 'title', actors: [hanzo({ x: 0, z: 0, face: .5 })], shots: [{ d: 26, linear: 1, from: [2.4, 1.2, 3.6], to: [-1.8, 1.6, 3.5], at: [-.8, 1.15, 0], at2: [.7, 1.2, 0], fov: 38 }] },
  { place: 'shrine', sky: 'mist', music: 'title', actors: [hanzo({ x: 0, z: 0, face: .4, stance: 'hasso', calm: false })], shots: [{ d: 26, linear: 1, from: [2.8, 1.1, 3.4], to: [-1.8, 1.6, 3.8], at: [-.8, 1.2, 0], at2: [.7, 1.2, 0], fov: 38 }] },
];
export const PLAYS = {
  prologue: [
    { place: 'field', sky: 'sunset', music: 'film', actors: [{ cast: 'general', weapon: 'katana', x: 0, z: -4, face: .15, stance: 'hasso', scale: 1.05 }, ...[-3, -1.6, 1.6, 3].map((x, i) => ({ cast: i % 2 ? 'samurai' : 'ashigaru', weapon: i % 2 ? 'katana' : 'yari', x, z: -5.4 - (i % 3) * .5, face: .1 })), ...[-2.4, .2, 2.6].map((x) => ({ cast: 'ashigaru', weapon: 'yari', x, z: -7.4, face: .1 }))], shots: [{ d: 5.5, from: [-6, .7, 1.5], to: [-1.8, 1.3, -.8], at: [0, 1.3, -5], fov: 40, text: N_('The lords of Japan had fought for a hundred years, and had forgotten why.') }, { d: 4.5, from: [.9, 1.55, -2.4], to: [.45, 1.6, -2.9], at: [0, 1.55, -4], fov: 30, text: N_('The Black General still remembered. He wanted everything.') }] },
    { place: 'shrine', sky: 'night', music: 'film', actors: [{ cast: 'oni', weapon: 'kanabo', x: 0, z: -3, face: .1, scale: 1.55, stance: 'club', do: [[2.6, { ev: { type: 'roar' }, mood: { angry: 1, shout: 1 } }]] }], shots: [{ d: 5.2, from: [2.4, .5, 2.4], to: [1.0, .8, 0.6], at: [0, 1.6, -3], at2: [0, 2.35, -3], fov: 44, text: N_('Where armies burned the shrines, older things woke up. They were hungry.') }] },
    { place: 'court', sky: 'dusk', music: 'film', actors: [hanzo({ x: 0, z: 1.2, face: Math.PI, kneel: 1, sheathed: true, stance: 'rest' }), { cast: 'shogun', weapon: 'fan', x: 0, z: -1.6, face: 0, stance: 'relaxed', calm: true }, { cast: 'samurai2', weapon: 'katana', x: -2.4, z: -2.4, face: .4, stance: 'rest', sheathed: true, calm: true }, { cast: 'samurai2', weapon: 'katana', x: 2.4, z: -2.4, face: -.4, stance: 'rest', sheathed: true, calm: true }], shots: [{ d: 5.4, from: [2.6, 1.5, 3.8], to: [1.1, 1.5, 3.3], at: [0, .95, 0], fov: 42, text: N_('The shogun had one man left whom nobody had ever bought.') }, { d: 4.6, from: [-1.4, .95, -.4], to: [-.9, .9, .0], at: [0, .92, 1.2], fov: 34, text: N_('His name was Hattori Hanzo. This is his road, in forty chapters.') }] }],
  after10: [{ place: 'pass', sky: 'golden', music: 'film', actors: [hanzo({ x: 0, z: 1, face: Math.PI, vz: -.9 })], shots: [{ d: 6, from: [2.6, 1.2, -5.5], to: [1.6, 1.4, -6], at: [0, 1.1, 0], at2: [0, 1.2, -3.4], fov: 38, text: N_('The Red Oni fell at dawn. In the villages they began to leave rice by the road for the man from Iga.') }] }],
  after20: [{ place: 'garden', sky: 'sunset', music: 'film', actors: [hanzo({ x: -.7, z: 0, face: 1.2, kneel: 1, sheathed: true, stance: 'rest' }), { cast: 'emperor', weapon: 'none', x: 1.1, z: .4, face: -1.7, stance: 'rest', calm: true }], shots: [{ d: 6.5, from: [3.2, 1.3, 3.6], to: [1.6, 1.5, 3.9], at: [.2, 1, 0], fov: 38, text: N_('When the storm dragon was dead the rain stopped, and the emperor himself came out to see who had done it.') }] }],
  after30: [{ place: 'gate', sky: 'night', music: 'film', actors: [{ cast: 'general', weapon: 'katana', x: 0, z: -2, face: .1, stance: 'hasso', scale: 1.05, mood: { angry: 1 } }, ...[-2.6, -1.3, 1.3, 2.6].map((x) => ({ cast: 'samurai3', weapon: 'katana', x, z: -3.4, face: .05 }))], shots: [{ d: 6, from: [-3, .6, 2.6], to: [-.9, 1.2, .6], at: [0, 1.5, -2], fov: 38, text: N_('The dead lay still again. But the Black General had counted the days that Hanzo was away, and they were enough.') }] }],
  epilogue: [
    { place: 'palace', sky: 'golden', music: 'win', actors: [hanzo({ x: 0, z: 1, face: Math.PI, kneel: 1, sheathed: true, stance: 'rest' }), { cast: 'emperor', weapon: 'none', x: -.8, z: -2, face: .2, stance: 'rest', calm: true }, { cast: 'shogun', weapon: 'fan', x: 1, z: -2, face: -.2, stance: 'relaxed', calm: true }, { cast: 'tomoe', weapon: 'naginata', x: 2.9, z: -.6, face: -1.2, stance: 'rest', calm: true }], shots: [{ d: 6.5, from: [3.0, 1.8, 4.4], to: [1.2, 1.5, 4], at: [0, 1, -.8], fov: 42, text: N_('Eight heads had fallen into the sea. They offered him a castle, a province and a new name.') }] },
    { place: 'shore', sky: 'sunset', music: 'win', actors: [hanzo({ x: 0, z: 1.5, face: Math.PI, vz: -.55, sheathed: true, stance: 'rest' })], shots: [{ d: 6, from: [1.4, 1.4, 5.4], to: [.6, 1.9, 6.6], at: [0, 1.1, 0], fov: 40, text: N_('Hattori Hanzo asked for a bamboo sword and a dojo with a leaking roof.') }, { d: 5, from: [-3, 1, -3.4], to: [-2.4, 1.3, -3.8], at: [0, 1.2, -1.6], fov: 34, text: N_('He got both.') }] }],
};
/** The camera before a chapter: the place, the hero, the enemy. */
export function opening(fight, level, stage) {
  const p = fight.player, f = level.mode === 'battle' ? fight.all.find((e) => e.team === 1) : fight.foe || fight.all.find((e) => e.team === 1), b = f?.def.boss || f?.def.rig, fx = f?.x || 0, fz = f?.z ?? -3, s = f?.def.scale || 1, inn = stage?.inside, w = inn ? Math.min(inn.w, 7) : 11, d = inn ? Math.min(inn.d, 8) : 12, h = inn ? Math.min(inn.h - .4, 3) : 4.5; const shots = [{ d: 3.1, from: [-w * .85, h, d * .8], to: [-w * .35, h * .55, d * .75], at: [0, 1.2, -1], fov: 48 }, { d: 2.1, from: [p.x + .95, 1.5, p.z - 1.75], to: [p.x + .55, 1.62, p.z - 1.55], at: [p.x, 1.5, p.z], fov: 32 }];
  if (b === 'orochi') shots.push({ d: 3.8, from: [4.2, 1.9, 1.6], to: [2.2, 1.5, .1], at: [-1.2, .8, -5], fov: 44, foe: f.id });
  else if (f) { const face = f.face, y = b === 'giant' ? 5.2 : b === 'dragon' || b === 'orochi' ? (f.hy || 2.4) : 1.55 * s, x = f.hx ?? fx, z = f.hz ?? fz, r = b === 'giant' ? 8 : b === 'orochi' ? 6.5 : b === 'dragon' ? 3.6 : f.def.rig ? 3.4 : 1.6 * s + .5, sx = Math.sin(face + .35), sz = Math.cos(face + .35); shots.push({ d: b ? 3.4 : 2.2, from: [x + sx * r * 1.35, b === 'giant' ? 1.2 : y * .8 + .1, z + sz * r * 1.35], to: [x + sx * r, b === 'giant' ? 2.4 : y + .05, z + sz * r], at: [x, y * .85, z], at2: [x, y, z], fov: 38, foe: f.id }); } return shots;
}
