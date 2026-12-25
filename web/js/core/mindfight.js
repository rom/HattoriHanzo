// The five rings on the training floor, with the same face to the outside as a Fight.
import { rng } from './rng.js';
import { MOVES, WEAPONS } from './moves.js';
import { MindGame, RINGS, RING_INFO } from './mind.js';
import { DT } from './fight.js';
import { difficulty } from './levels.js';
const VIEW = { earth: 'sDou', water: 'sKote', fire: 'sMen', wind: 'sKote', void: 'sTsuki' };
export class MindFight {
  constructor(level, hero, diff = 'normal', seed = 1, { demo = false } = {}) {
    Object.assign(this, { level, hero, demo, diff: difficulty(diff), r: rng(seed), time: 0, all: [], shots: [], marks: [], events: [], over: null, slow: 0, wave: 0, waves: 1, kills: 0, hitsTaken: 0, parries: 0, best: 0, combo: 0, points: 0, lost: 0, R: 5, mind: true });
    this.game = new MindGame({ style: level.mind, points: level.points, seed, react: this.diff.react }); const w = WEAPONS.shinai, mk = (id, o) => { const e = { id, y: 0, vx: 0, vz: 0, state: 'free', t: 0, alive: true, hp: 100, max: 100, st: 100, stMax: 100, ki: 0, post: 0, guard: 0, hurtT: 0, weapon: 'shinai', w, ai: {}, ...o }; this.all.push(e); return e; };
    this.player = mk(1, { kind: 'hero', team: 0, x: 0, z: 1.35, face: Math.PI, isPlayer: true, def: { cast: 'hanzo_dojo', scale: 1, r: .38, voice: .5 } }); this.foe = mk(2, { kind: level.foe, team: 1, x: 0, z: -1.35, face: 0, def: { cast: level.foe, scale: 1, r: .38, voice: level.foe === 'tomoe_dojo' ? .95 : .4 } }); this.player.tgt = this.foe; this.foe.tgt = this.player; this.maxPoints = level.points; this.limit = Math.max(4, 14 - this.diff.react * 4); this.phase = 'think'; this.t = 0;
  }
  ev(type, o = {}) { this.events.push({ type, ...o }); }
  step(i = {}) {
    let dt = DT; if (this.slow > 0) { this.slow -= dt; dt *= .3; } this.time += dt; this.t += dt; const p = this.player, f = this.foe; for (const e of this.all) { e.t += dt; e.hurtT = Math.max(0, e.hurtT - dt); const hz = e === p ? 1.35 : -1.35; const k = this.phase === 'think' ? 2.5 : 0; e.vz = (hz - e.z) * k; e.z += e.vz * dt + (e.kz || 0) * dt; e.kz = (e.kz || 0) * Math.exp(-6 * dt); if (e.state === 'attack') { const m = e.move, d = e.t; e.ph = d < m.w ? d / m.w : d < m.w + m.a ? 1 + (d - m.w) / m.a : 2 + (d - m.w - m.a) / m.r; if (e.ph >= .4 && e.ph < 2) e.z += (e === p ? -1 : 1) * (Math.abs(p.z - f.z) > 1.75 ? 2.2 : 0) * dt; if (e.ph >= 3) { e.state = 'free'; e.t = 0; } } if (e.state === 'stun' && e.t > .8) { e.state = 'free'; e.t = 0; } }
    if (this.over) return;
    if (this.phase === 'think') { p.stance = null; f.stance = this.t > .5 ? RING_INFO[this.game.tell].stance : null; let ring = i.ring; if (this.demo && this.t > 2.4) ring = this.r.chance(.62) ? RINGS.findIndex((x) => RING_INFO[x].beats.includes(this.game.tell)) : this.r.int(0, 4); if (ring === undefined && this.t > this.limit) ring = this.r.int(0, 4); if (ring !== undefined && this.t > .3) { this.last = this.game.play(RINGS[ring]); p.stance = RING_INFO[this.last.me].stance; f.stance = RING_INFO[this.last.foe].stance; this.go('reveal'); this.ev('reveal', this.last); } }
    else if (this.phase === 'reveal' && this.t > .95) { const q = this.last.result; for (const e of [p, f]) if (q === 0 || (e === p) === q > 0) { e.move = MOVES[VIEW[e === p ? this.last.me : this.last.foe]]; e.state = 'attack'; e.t = 0; e.ph = 0; this.ev('begin', { id: e.id, move: e.move.id }); } this.go('clash'); }
    else if (this.phase === 'clash' && this.t > .24 && !this.hit) { this.hit = true; const q = this.last.result, a = q >= 0 ? p : f, o = a === p ? f : p, at = { x: 0, y: 1.35, z: (p.z + f.z) / 2 }; this.ev('swing', { id: a.id, x: a.x, z: a.z, snd: 'bamboo' }); if (q === 0) { this.ev('block', { id: o.id, by: a.id, bamboo: true, ...at }); for (const e of [p, f]) e.kz = e === p ? 2 : -2; } else { o.state = 'stun'; o.t = 0; o.hurtT = .25; o.hurtDir = o.face; o.kz = o === p ? 3.2 : -3.2; this.points = this.game.me; this.lost = this.game.foe; if (o === p) { this.hitsTaken++; this.combo = 0; } else { this.combo = this.game.streak; this.best = Math.max(this.best, this.combo); } this.ev('hit', { id: o.id, by: a.id, dmg: 0, blunt: true, crit: false, a: o.face, ...at }); this.ev('point', { mine: a === p, me: this.points, foe: this.lost }); this.slow = .35; } }
    else if (this.phase === 'clash' && this.t > 1.5) { if (this.game.over) { this.over = { won: this.game.won, why: this.game.won ? '' : 'Your opponent saw through you.' }; this.ev('over', this.over); } else { this.go('think'); this.hit = false; } }
  }
  go(p) { this.phase = p; this.t = 0; }
  report() { return { won: !!this.over?.won, time: Math.round(this.time * 10) / 10, health: Math.round(100 * (1 - this.lost / this.maxPoints)), combo: this.best, parries: 0, kills: 0, taken: this.hitsTaken, vip: 0 }; }
}
