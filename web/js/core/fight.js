// The fight itself: a deterministic simulation without any pictures. The
// screen, the speakers and the tests all listen to the events it emits.
import { rng, clamp, wrap } from './rng.js';
import { MOVES, WEAPONS } from './moves.js';
import { KINDS } from './kinds.js';
import { spawnBoss, stepBoss } from './bosses.js';
import { difficulty } from './levels.js';
export const DT = 1 / 60;
const TAU = Math.PI * 2, D = Math.hypot;
const ARENA = { dojo: 5.4, yard: 9, hall: 7, court: 12, roof: 8, cave: 11, palace: 9, shrine: 11, garden: 9 };

export class Fight {
  /** level: an entry of LEVELS, hero: heroStats(), diff: difficulty id. */
  constructor(level, hero, diff = 'normal', seed = 1, { demo = false, assist = false } = {}) {
    Object.assign(this, { level, hero, demo, assist, diff: difficulty(diff), r: rng(seed), time: 0, all: [], shots: [], marks: [], events: [], wave: -1, over: null, slow: 0, freeze: 0, points: 0, lost: 0, kills: 0, hitsTaken: 0, parries: 0, combo: 0, best: 0, nextId: 1, pause: 1.2, tokens: 0 });
    this.R = ARENA[level.place] || 14; this.path = level.mode === 'escort' ? 46 : 0; this.shift = 0; // escort: how far the road has been walked
    this.grow = 1 + (level.n - 1) * 0.030; const w = WEAPONS[level.weapon || 'katana'];
    const school = level.weapon === 'shinai';
    this.player = this.add({ kind: 'hero', team: 0, x: 0, z: 3.2, face: Math.PI, weapon: level.weapon || 'katana', w, def: { cast: school || level.weapon === 'fists' ? 'hanzo_dojo' : 'hanzo', r: .38, scale: 1, speed: 1, poise: 100, block: .5, parry: .2, dodge: .2, combo: .5, near: 1.9, wait: [.3, .9], moves: (w.combo || []).map((m) => [m, 1]).concat([[w.heavy, .7]]), voice: .5 }, hp: hero.hp, st: hero.stamina, power: hero.strength, isPlayer: true, ki: 0 });
    if (level.vip) { const v = this.spawn(level.vip, 0, 0, level.mode === 'escort' ? 1.4 : -1.2); v.hp = v.max = v.max * (1 + level.n * .02); this.vip = v; if (level.mode === 'escort') { v.face = Math.PI; this.player.z = -1; } }
    if (level.mode === 'battle') this.armies(); else this.nextWave();
    this.maxPoints = level.points || 0;
  }
  ev(type, o = {}) { this.events.push({ type, ...o }); }
  add(o) { const e = { id: this.nextId++, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, state: 'free', t: 0, post: 0, ki: 0, alive: true, hits: new Set(), combo: 0, guard: 0, guardT: 9, stun: 0, kx: 0, kz: 0, inv: 0, ai: { wait: this.r.range(.4, 1.6), dir: this.r.sign(), think: 0 }, name: o.kind, ...o }; e.max ??= e.hp; e.stMax ??= e.st ?? 100; e.st = e.stMax; e.r = e.def.r; this.all.push(e); return e; }
  spawn(kind, team, x, z, o = {}) {
    const def = KINDS[kind], foe = team === 1, vip = def.vip; const hp = def.hp * (foe ? this.grow * this.diff.ehp * (this.level.hp || 1) * (def.boss || this.level.boss ? 1.15 : this.level.mode === 'duel' && !this.level.weapon ? 1.75 : this.level.weapon === 'fists' ? 1.6 : 1) * (1 + (this.hero.strength - 1) * .72) : 1.0 + (this.level.n * .015));
    const e = this.add({ kind, team, x, z, def, weapon: def.weapon, w: WEAPONS[def.weapon], hp, power: def.power * (foe ? this.diff.edmg * (1 + (this.level.n - 1) * .007) * (this.level.power || 1) * (this.level.mode === 'battle' ? .62 : 1) : 1), st: 100, vip, face: Math.atan2(-x, -z), ...o });
    if (def.boss) spawnBoss(this, e, o.i || 0, o.n || 1); return e;
  }
  armies() {
    this.queue = []; for (const [k, n] of this.level.foes) for (let i = 0; i < n; i++) this.queue.push(k); this.queue.sort(() => this.r() - .5); if (this.level.foes.some(([k]) => k === 'general')) { this.queue = this.queue.filter((k) => k !== 'general'); this.queue.push('general'); }
    this.foeTotal = this.queue.length; this.friends = []; for (const [k, n] of this.level.allies) for (let i = 0; i < n; i++) this.friends.push(k); this.wave = 0; this.waves = 1;
    this.friends.forEach((k, i) => this.spawn(k, 0, (i - this.friends.length / 2) * 1.5 + this.r.range(-.3, .3), 5 + (i % 2) * 1.4 + this.r.range(-.4, .4), { face: Math.PI }));
    this.field = Math.min(12, this.queue.length); for (let i = 0; i < this.field; i++) this.reinforce((i - this.field / 2) * 1.6, -7 - (i % 2) * 1.5); this.ev('wave', { n: 1, of: 1 });
  }
  reinforce(x = this.r.range(-8, 8), z = -this.R + .5) { const k = this.queue.shift(); if (k) this.spawn(k, 1, x, z, { face: 0 }); }
  nextWave() {
    const lv = this.level, list = lv.together ? [lv.foes] : lv.foes.map((x) => [x]); this.waves = list.length; if (++this.wave >= list.length) return false;
    const group = list[this.wave].flatMap(([k, n]) => Array.from({ length: n }, (_, i) => [k, i, n]));
    group.forEach(([k, i, n], j) => { const spread = group.length > 1 ? (j / (group.length - 1) - .5) * Math.min(2.4, .8 * group.length) : 0, d = Math.min(this.R * .8, lv.mode === 'duel' || lv.mode === 'points' ? 3.2 : 7), a = Math.PI + spread + (this.wave && lv.mode !== 'duel' ? this.r.range(-.7, .7) : 0); const c = lv.mode === 'escort' ? this.vip : { x: 0, z: 0 }; let x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; const e = this.spawn(k, 1, x, z, { i, n }); if (KINDS[k].jump && !lv.tutorial) { e.y = 6 + j * 1.2; e.state = 'drop'; } });
    if (this.wave) for (const e of [this.player, this.vip]) if (e?.alive) e.hp = Math.min(e.max, e.hp + e.max * .16); this.ev('wave', { n: this.wave + 1, of: list.length, kinds: group.map((g) => g[0]) }); return true;
  }
  foes(e) { return this.all.filter((o) => o.team !== e.team && o.alive); }
  nearest(e, max = 99, f = () => true) { let b = null, bd = max; for (const o of this.all) if (o.alive && o.team !== e.team && f(o)) { const s = o.spot || o, d = D(s.x - e.x, s.z - e.z) - (o.spot ? 0 : 0); if (d < bd) { bd = d; b = o; } } return b; }
  mark(e, shape, x, z, r, dur, a = 0, arc = 0, done = null) { const m = { id: this.nextId++, shape, x, z, r, a, arc, t: 0, dur, done, by: e.id }; this.marks.push(m); this.ev('mark', { mark: m }); return m; }

  // --- one step --------------------------------------------------------------
  step(input = {}) {
    if (this.over) this.overT = (this.overT || 0) + DT;
    if (this.freeze > 0) { this.freeze -= DT; this.hold(input); return; }
    let dt = DT; if (this.slow > 0) { this.slow -= DT; dt *= .3; }
    this.time += dt; this.input = this.merge(input);
    for (const e of this.all) { if (e.def.boss) { if (e.alive && !this.over) stepBoss(this, e, dt); else if (!e.alive) e.t += dt; } else this.one(e, dt); }
    this.separate(); this.shoot(dt);
    for (const m of [...this.marks]) { m.t += dt; if (m.t >= m.dur) { this.marks.splice(this.marks.indexOf(m), 1); m.done?.(); } }
    this.rules(dt);
  }
  hold(i) { this.buf ||= {}; for (const k of ['light', 'heavy', 'dodge', 'special', 'swap', 'parry']) if (i[k]) this.buf[k] = true; }
  merge(i) { const b = this.buf; this.buf = null; return b ? { ...i, ...b } : i; }

  one(e, dt) {
    e.t += dt; e.inv = Math.max(0, e.inv - dt); e.guardT += dt; e.hurtT = Math.max(0, (e.hurtT || 0) - dt);
    const f = Math.exp(-7 * dt); e.kx *= f; e.kz *= f;
    if (e.state !== 'attack' && e.state !== 'dodge') { e.st = Math.min(e.stMax, e.st + dt * (e.guard ? 9 : 30)); e.post = Math.max(0, e.post - dt * (e.guard ? 7 : 11)); }
    let mx = 0, mz = 0, sp = 0; e.guard = 0;
    switch (e.state) {
      case 'free': { const c = e.isPlayer ? this.control(e, dt) : this.think(e, dt); if (e.state === 'free' && c) { mx = c.mx; mz = c.mz; sp = c.sp; if (c.guard) { e.guard = 1; } } break; }
      case 'attack': this.attack(e, dt); break;
      case 'dodge': { const k = e.t / .36; sp = 7.4 * (1 - k * k); mx = e.dx; mz = e.dz; if (k >= 1) this.to(e, 'free'); break; }
      case 'leap': this.leaping(e, dt); break;
      case 'drop': e.y -= dt * 9; if (e.y <= 0) { e.y = 0; this.to(e, 'free'); e.ai.wait = this.r.range(.5, 1.2); this.ev('land', { id: e.id, x: e.x, z: e.z, soft: 1 }); } break;
      case 'stun': if (e.t > e.stun) this.to(e, 'free'); break;
      case 'broken': if (e.t > (e.def.monster ? 2.6 : 1.9)) { e.post = 0; this.to(e, 'free'); } break;
      case 'down': if (e.t > 1.5) { this.to(e, 'free'); e.inv = .5; } break;
      case 'dead': break;
    }
    if (e.web > 0) { e.web -= dt; sp *= .4; }
    const k = 1 - Math.exp(-(e.state === 'dodge' ? 40 : 12) * dt); e.vx += (mx * sp - e.vx) * k; e.vz += (mz * sp - e.vz) * k; e.x += (e.vx + e.kx) * dt; e.z += (e.vz + e.kz) * dt;
    const c = this.level.mode === 'escort' ? this.vip : null, lim = this.R + (e.alive ? 0 : 1); if (c) { const d = e.x; if (Math.abs(d) > 5) e.x = Math.sign(d) * 5; if (e.isPlayer) e.z = clamp(e.z, c.z - 8, c.z + 8); } else { const d = D(e.x, e.z); if (d > lim) { e.x *= lim / d; e.z *= lim / d; } }
  }
  to(e, s, o) { e.state = s; e.t = 0; Object.assign(e, o); }
  turn(e, a, sp, dt) { e.face = wrap(e.face + clamp(wrap(a - e.face), -sp * dt, sp * dt)); }
  target(e) { let t = e.tgt; if (!t || !t.alive || t.team === e.team || (e.isPlayer && t.def.boss && !t.reach && this.all.some((o) => o.alive && o.reach && o.team !== e.team))) { t = e.tgt = this.nearest(e, 99, (o) => !o.def.boss || o.reach) || this.nearest(e); } return t; }

  control(e, dt) {
    const i = this.input, t = this.target(e); if (this.over) return null;
    if (i.swap) { const l = this.foes(e).sort((a, b) => wrap(Math.atan2(a.x - e.x, a.z - e.z) - e.face) - wrap(Math.atan2(b.x - e.x, b.z - e.z) - e.face)); if (l.length > 1) { e.tgt = l[(l.indexOf(t) + 1) % l.length]; this.ev('swap', { id: e.tgt.id }); } }
    const s = t && (t.spot || t), m = D(i.mx || 0, i.mz || 0), far = !t || D(s.x - e.x, s.z - e.z) > 9;
    if (t && !far) this.turn(e, Math.atan2(s.x - e.x, s.z - e.z), 11, dt); else if (m > .1) this.turn(e, Math.atan2(i.mx, i.mz), 11, dt);
    if (i.dodge && e.st >= 12) { this.dodge(e, m > .2 ? i.mx / m : -Math.sin(e.face), m > .2 ? i.mz / m : -Math.cos(e.face)); return null; }
    if (i.special && e.ki >= 100) { e.ki = 0; this.begin(e, e.w.special); this.ev('special', { id: e.id }); e.inv = .55; return null; }
    if (i.heavy && e.st >= 8) { this.begin(e, m > .5 && this.forward(e, i) > .6 && t && D(s.x - e.x, s.z - e.z) > 2.6 ? e.w.dash : e.w.heavy); return null; }
    if (i.light && e.st >= 5) { const c = e.w.combo; e.combo = e.lastEnd !== undefined && this.time - e.lastEnd < .35 ? (e.combo + 1) % c.length : 0; this.begin(e, c[e.combo]); return null; }
    if (i.guard) { if (!e.wasGuard) e.guardT = 0; e.wasGuard = true; } else e.wasGuard = false;
    const run = far || i.run ? 1.35 : 1; return { mx: m > 1 ? i.mx / m : i.mx || 0, mz: m > 1 ? i.mz / m : i.mz || 0, sp: (i.guard ? 1.7 : 3.9) * run, guard: i.guard };
  }
  forward(e, i) { const m = D(i.mx || 0, i.mz || 0) || 1; return ((i.mx || 0) * Math.sin(e.face) + (i.mz || 0) * Math.cos(e.face)) / m; }
  dodge(e, dx, dz) { e.st -= 12; this.to(e, 'dodge', { dx, dz, inv: .26 }); this.ev('dodge', { id: e.id, x: e.x, z: e.z }); }
  begin(e, id) {
    const m = MOVES[id]; if (!m) return; const pace = e.isPlayer ? 1 : this.diff.pace; this.to(e, 'attack', { move: m, ph: 0, struck: false, rate: pace, queued: null }); e.st = Math.max(0, e.st - m.st); e.hits = new Set(); e.guard = 0;
    this.ev('begin', { id: e.id, move: m.id }); if (m.warn && e.team === 1) this.ev('warn', { id: e.id, unb: m.unb }); if (m.shock) this.mark(e, 'circle', e.x + Math.sin(e.face) * 2.2 * e.def.scale * .8, e.z + Math.cos(e.face) * 2.2 * e.def.scale * .8, m.shock, m.w / pace);
    if (m.leap) { const t = this.target(e); if (t) { const T = m.w / pace; this.to(e, 'leap', { move: m, sx: e.x, sz: e.z, tx: t.x + t.vx * .4, tz: t.z + t.vz * .4, T }); this.mark(e, 'circle', e.tx, e.tz, m.leap, T); } }
  }
  leaping(e, dt) { const k = e.t / e.T; if (k < 1) { const q = clamp((k - .3) / .7, 0, 1); e.x = e.sx + (e.tx - e.sx) * q; e.z = e.sz + (e.tz - e.sz) * q; e.y = Math.sin(q * Math.PI) * 4.5; } else if (!e.struck) { e.y = 0; e.struck = true; e.hits = new Set(); this.ev('slam', { x: e.x, z: e.z, r: e.move.leap }); for (const o of this.foes(e)) if (D(o.x - e.x, o.z - e.z) < e.move.leap) this.strike(e, o, e.move); } else if (e.t > e.T + e.move.r) { e.struck = false; this.to(e, 'free'); e.ai.wait = .8; } }
  attack(e, dt) {
    const m = e.move, d = e.t * e.rate, w = m.w, a = m.a, r = m.r; const was = e.ph; e.ph = d < w ? d / w : d < w + a ? 1 + (d - w) / a : 2 + (d - w - a) / r;
    const t = e.isPlayer ? this.target(e) : e.tgt, s = t && (t.spot || t);
    if (s && e.ph < (e.isPlayer ? 1.1 : .8)) this.turn(e, Math.atan2(s.x - e.x, s.z - e.z), e.isPlayer ? 9 : 4.2 * this.diff.react ** .3, dt);
    // step in, but not through the opponent
    if (e.ph > .35 && e.ph < 2) { const gap = s ? D(s.x - e.x, s.z - e.z) - (t.spot ? t.spot.r : t.r) - e.r : 9, go = gap > (m.special ? .5 : .75) * (e.def.scale > 1.2 ? 1.6 : 1) ? m.adv * (e.def.scale > 1.2 ? 1.3 : 1) / ((w * .65 + a) / e.rate) : 0; e.x += Math.sin(e.face) * go * dt; e.z += Math.cos(e.face) * go * dt; }
    if (was < 1 && e.ph >= 1) { this.ev('swing', { id: e.id, x: e.x, z: e.z, snd: m.snd, big: m.heavy || e.def.scale > 1.2 }); if (m.proj) this.launch(e, m); if (m.shock) { const x = e.x + Math.sin(e.face) * 2.2 * e.def.scale * .8, z = e.z + Math.cos(e.face) * 2.2 * e.def.scale * .8; this.ev('slam', { x, z, r: m.shock }); for (const o of this.foes(e)) if (D(o.x - x, o.z - z) < m.shock && !e.hits.has(o.id)) { e.hits.add(o.id); this.strike(e, o, m); } } }
    if (e.ph >= 1 && e.ph < 2 && !m.proj && !m.shock) { const L = m.reach * (e.def.scale > 1.2 ? e.def.scale * .78 : 1); for (const o of this.foes(e)) { if (e.hits.has(o.id) || (o.def.boss && !o.reach) || o.state === 'drop' || o.y > 2) continue; const p = o.spot || o, dx = p.x - e.x, dz = p.z - e.z, dist = D(dx, dz) - (o.spot ? o.spot.r : o.r); if (dist < L && (Math.abs(wrap(Math.atan2(dx, dz) - e.face)) < m.arc + (o.spot ? .4 : .12) || dist < .15)) { e.hits.add(o.id); this.strike(e, o, m); if (e.state !== 'attack') return; } } }
    if (e.isPlayer) { const i = this.input; if (e.ph > 1.2) { if (i.light) e.queued = 'light'; if (i.heavy) e.queued = 'heavy'; } if (i.dodge) e.queued = 'dodge';
      if (e.queued && e.ph > 2.28) { const q = e.queued, c = e.w.combo; e.queued = null; if (q === 'dodge') { if (e.st >= 12) { const mm = D(i.mx || 0, i.mz || 0); this.dodge(e, mm > .2 ? i.mx / mm : -Math.sin(e.face), mm > .2 ? i.mz / mm : -Math.cos(e.face)); } } else if (q === 'light' && e.st >= 5) { e.combo = (e.combo + 1) % c.length; this.begin(e, c[e.combo]); } else if (q === 'heavy' && e.st >= 8) this.begin(e, e.w.heavy); return; } }
    if (e.ph >= 3) { e.ph = 3; e.lastEnd = this.time; this.to(e, 'free'); if (!e.isPlayer) { const again = this.r.chance(e.def.combo) && e.ai.chain < 3 && e.tgt?.alive; e.ai.chain = again ? e.ai.chain + 1 : 0; e.ai.wait = again ? .02 : this.r.range(...e.def.wait) * (e.team ? this.diff.wait : 1); if (!again) e.ai.token = false; } }
  }
  launch(e, m) {
    const t = this.target(e), n = m.proj === 'star' && e.kind === 'ninjaRed' ? 3 : 1, y = 1.3 * (e.def.scale || 1); if (m.proj === 'wind') { this.ev('gust', { x: e.x, z: e.z, a: e.face, id: e.id }); for (const o of this.foes(e)) { const dx = o.x - e.x, dz = o.z - e.z; if (D(dx, dz) < 7 && Math.abs(wrap(Math.atan2(dx, dz) - e.face)) < .55) this.strike(e, o, m); } return; }
    for (let i = 0; i < n; i++) { const a = e.face + (i - (n - 1) / 2) * .16, sp = m.proj === 'star' ? 13 : 9; this.shots.push({ id: this.nextId++, kind: m.proj, x: e.x + Math.sin(a) * .6, y, z: e.z + Math.cos(a) * .6, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: t ? (1.1 - y) / Math.max(.3, D(t.x - e.x, t.z - e.z) / sp) : 0, by: e, move: m, t: 0 }); }
  }
  shoot(dt) { for (const s of [...this.shots]) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; let gone = s.t > 2.2 || s.y < 0; for (const o of this.all) if (!gone && o.alive && o.team !== s.by.team && !o.def.boss && D(o.x - s.x, o.z - s.z) < o.r + .2) { if (o.inv > 0) continue; const back = Math.atan2(s.by.x - o.x, s.by.z - o.z), facing = Math.abs(wrap(back - o.face)) < 1.2; if (o.guard && facing) { const p = o.isPlayer && o.guardT < this.diff.parry; this.ev(p ? 'parry' : 'block', { id: o.id, by: s.by.id, x: s.x, y: s.y, z: s.z, shot: 1 }); if (p) { o.ki = Math.min(100, o.ki + 12); this.parries++; } } else { this.strike(s.by, o, s.move, true); if (s.kind === 'web') o.web = 2.5; } gone = true; } if (gone) { this.shots.splice(this.shots.indexOf(s), 1); this.ev('shotEnd', { s }); } } }

  /** a hits o with move m: dodge, parry, block or damage. */
  strike(a, o, m, shot = false) {
    const ax = (a.hx ?? a.x), az = (a.hz ?? a.z), back = Math.atan2(ax - o.x, az - o.z), at = { x: (o.spot || o).x + Math.sin(back) * o.r * .5, z: (o.spot || o).z + Math.cos(back) * o.r * .5, y: o.def.boss ? (o.hy || 1) + .1 : 1.15 * (o.def.scale || 1) }, pl = o.isPlayer;
    if (o.inv > 0) { if (pl && o.state === 'dodge' && o.t < .16 && !shot) { this.slow = Math.max(this.slow, .5); o.ki = Math.min(100, o.ki + 14); this.ev('evade', { id: o.id, ...at }); } return; }
    const facing = o.def.boss ? false : Math.abs(wrap(back - o.face)) < 1.45; let dmg = m.dmg * a.power * (a.isPlayer && this.assist ? 1.3 : 1);
    if (o.guard && facing && !o.def.boss) {
      const perfect = pl ? o.guardT < this.diff.parry : this.r.chance(o.def.parry * Math.min(1.4, this.diff.react));
      if (perfect && (!m.unb || pl) && !(m.name === 'boss' || m.name === 'breath')) { // turned aside
        o.ki = Math.min(100, o.ki + 18); a.post = Math.min(100, a.post + (pl ? 38 : 16) * 60 / (a.def.poise || 60)); if (pl) { this.parries++; this.freeze = .07; } this.ev('parry', { id: o.id, by: a.id, ...at }); if (a.post >= 100) this.crush(a); else if (!a.def.boss && !(a.def.monster && a.def.poise > 120)) this.to(a, 'stun', { stun: pl ? .75 : .38, move: a.move }); if (!pl) { o.ai.wait = .05; o.ai.token = true; } this.push(a, o, 1.6); return;
      }
      if (!m.unb) { const st = o.st; o.st = Math.max(0, o.st - m.dmg * .7); o.post += m.pos * (st < 10 ? 1.7 : 1) * 60 / (pl ? 90 : o.def.poise); this.ev('block', { id: o.id, by: a.id, heavy: m.heavy, bamboo: this.level.weapon === 'shinai', bare: a.w?.idle === 'fists', ...at }); this.push(o, a, m.heavy ? 3.4 : 1.8); if (a.isPlayer) a.ki = Math.min(100, a.ki + 3); if (o.post >= 100) this.crush(o); return; }
      dmg *= .75;
    }
    // points in the school: every clean hit counts and parts the two
    const crit = o.state === 'broken' || (o.def.boss && o.state === 'broken'), rear = !facing && !o.def.boss && !shot; if (crit) dmg *= 2.1; else if (rear) dmg *= 1.25; if (o.state === 'stun' && !pl) dmg *= 1.2; dmg *= this.r.range(.93, 1.07); if (o.team === 0 && !pl && !o.vip) dmg *= .7; if (pl && this.assist) dmg *= .6;
    o.hp -= dmg; o.hurtT = .25; o.post += m.pos * .6 * 60 / (o.def.poise || 60); if (a.isPlayer) { a.ki = Math.min(100, a.ki + (m.heavy ? 11 : 7)); this.combo++; this.comboT = 2.2; this.best = Math.max(this.best, this.combo); } if (pl) { this.hitsTaken++; this.combo = 0; o.inv = m.name === 'breath' ? 0 : .5; }
    const school = this.level.mode === 'points'; this.ev('hit', { id: o.id, by: a.id, dmg, crit, heavy: m.heavy || m.special, fire: m.fire, blunt: m.blunt || school || a.w?.model === 'kanabo' || a.def.boss, a: back, shot, ...at });
    if (a.isPlayer || pl) this.freeze = Math.max(this.freeze, crit || m.special ? .11 : m.heavy ? .08 : .045);
    if (school) { o.hp = Math.max(o.hp, 1); if (a.isPlayer || pl) { if (pl) this.lost++; else this.points++; this.ev('point', { mine: !pl, me: this.points, foe: this.lost }); for (const e of this.all) { const c = e.isPlayer ? 1 : -1; if (e === o) this.to(e, 'stun', { stun: .75 }); else if (e.state === 'attack' && e !== a) this.to(e, 'free'); e.inv = .9; e.ai.wait = 1 + this.r(); e.ai.token = false; } this.push(o, a, 6); return; } }
    if (o.hp <= 0) return this.kill(o, a, m, back);
    if (o.def.boss) { if (o.post >= 100 && o.state !== 'broken') this.crush(o); return; }
    const armoured = (o.def.poise > 120 || (o.state === 'attack' && o.move?.heavy)) && !m.special; this.push(o, a, (m.push || (m.heavy ? 4.2 : 2.4)) * (armoured ? .3 : 1));
    if (o.post >= 100 && o.state !== 'broken') this.crush(o); else if (m.push > 6 && !armoured) this.to(o, 'down', {}); else if (!armoured && o.state !== 'broken' && o.state !== 'down') { this.to(o, 'stun', { stun: m.heavy ? .5 : pl ? .30 : .34, dir: back }); o.ai.token = false; }
  }
  crush(o) { o.post = 100; if (o.def.boss) { o.state = 'broken'; o.t = 0; } else this.to(o, 'broken'); o.ai.token = false; this.ev('broken', { id: o.id, x: (o.spot || o).x, z: (o.spot || o).z }); this.slow = Math.max(this.slow, .25); }
  push(o, a, k) { if (o.def.boss) return; const ax = a.hx ?? a.x, az = a.hz ?? a.z, dx = o.x - ax, dz = o.z - az, d = D(dx, dz) || 1; o.kx += (dx / d) * k; o.kz += (dz / d) * k; }
  kill(o, a, m, back) {
    o.hp = 0; o.alive = false; o.breathing = false; o.dir = back; this.to(o, 'dead', { fall: this.r.int(0, 2) }); this.ev('die', { id: o.id, by: a.id, x: (o.spot || o).x, z: (o.spot || o).z, y: o.y, boss: o.def.boss || this.level.boss }); if (o.team === 1) this.kills++; if (a.isPlayer) { a.hp = Math.min(a.max, a.hp + a.max * (this.level.mode === 'battle' ? .06 : .035)); a.ki = Math.min(100, a.ki + 8); }
    const left = this.all.some((e) => e.alive && e.team === 1); if (o.team === 1 && !left && !this.queue?.length) this.slow = 1.0;
  }
  separate() { const l = this.all; for (let i = 0; i < l.length; i++) { const a = l[i]; if (!a.alive || a.y > 1 || a.def.boss === 'orochi' || a.def.boss === 'dragon') continue; for (let j = i + 1; j < l.length; j++) { const b = l[j]; if (!b.alive || b.y > 1 || b.def.boss === 'orochi' || b.def.boss === 'dragon') continue; const dx = b.x - a.x, dz = b.z - a.z, d = D(dx, dz) || .01, m = a.r + b.r + .12; if (d < m) { const k = (m - d) / d / 2, wa = a.def.boss ? 0 : b.def.boss ? 2 : 1, wb = 2 - wa; a.x -= dx * k * wa; a.z -= dz * k * wa; b.x += dx * k * wb; b.z += dz * k * wb; } } } }

  // --- opponents and friends -----------------------------------------------------
  think(e, dt) {
    if (this.over) return null; const d = e.def, ai = e.ai; ai.wait -= dt; ai.think -= dt;
    if (e.vip) return this.follow(e, dt);
    if (!e.tgt?.alive || ai.think < 0) { ai.think = this.r.range(1.2, 2.6); let t = this.nearest(e, 99, (o) => !o.def.boss || o.reach) || this.nearest(e); if (e.team === 1 && this.vip?.alive && this.level.mode !== 'battle') { if (this.r.chance(.42)) t = this.vip; else if (this.r.chance(.7)) t = this.player; } e.tgt = t; if (this.r.chance(.35)) ai.dir *= -1; }
    const t = e.tgt; if (!t) return null; const s = t.spot || t, dx = s.x - e.x, dz = s.z - e.z, dist = D(dx, dz) - (t.spot ? t.spot.r : 0), a = Math.atan2(dx, dz); this.turn(e, a, 6, dt);
    const react = (e.team ? this.diff.react : 1), near = d.near * (d.scale > 1.2 ? 1 : 1);
    // answer an attack that is on its way
    const thr = t.state === 'attack' && t.ph > .25 && t.ph < 1.6 && dist < t.move.reach * (t.def.scale > 1.2 ? 1.5 : 1) + .6 && Math.abs(wrap(a + Math.PI - t.face)) < .8; if (!thr) ai.saw = false; else if (!ai.saw) { ai.saw = true; const x = this.r(); ai.ans = x < d.dodge * react ? 'dodge' : x < (d.dodge + d.block) * Math.min(1.5, .4 + .6 * react) && !t.move.unb ? 'block' : null; if (ai.ans === 'dodge') { const sgn = this.r.sign(); this.to(e, 'dodge', { dx: Math.cos(a) * sgn * .8 - Math.sin(a) * .5, dz: -Math.sin(a) * sgn * .8 - Math.cos(a) * .5, inv: .24 }); this.ev('dodge', { id: e.id, x: e.x, z: e.z }); return null; } }
    if (thr && ai.ans === 'block') return { mx: -Math.sin(a) * .3, mz: -Math.cos(a) * .3, sp: 1, guard: true };
    const token = ai.token || t !== this.player || this.all.filter((o) => o.ai.token && o.alive && o.tgt === t).length < this.diff.tokens + 0;
    if (ai.wait <= 0 && token) { ai.token = true; const opts = d.moves.map(([id, w]) => { const m = MOVES[id], R = m.reach * (d.scale > 1.2 ? d.scale * .78 : 1); return [id, m.proj ? (dist > 3.2 && dist < 11 ? w : m.proj === 'wind' && dist < 6 ? w : 0) : m.leap ? (dist > 3 ? w : .3 * w) : dist < R + m.adv * .7 ? w : 0]; }); let sum = opts.reduce((q, o) => q + o[1], 0); if (sum > 0 && (dist < near + 1.2 || this.r.chance(.03))) { let x = this.r() * sum; for (const [id, w] of opts) if ((x -= w) <= 0 && w) { this.begin(e, id); return null; } } else if (sum > 0 && dist > near + 1.2 && opts.some(([id, w]) => w && (MOVES[id].proj || MOVES[id].leap)) && this.r.chance(.02)) { const l = opts.filter(([id, w]) => w && (MOVES[id].proj || MOVES[id].leap)); this.begin(e, this.r.pick(l)[0]); return null; }
      return { mx: Math.sin(a), mz: Math.cos(a), sp: (dist > 4 ? 4.2 : 2.9) * d.speed * (e.team ? this.diff.pace : 1) }; }
    // circle at a respectful distance
    const want = near + (token ? .7 : 1.7), k = clamp(dist - want, -1, 1), c = dist < want + 2 ? ai.dir * .75 : 0; return { mx: Math.sin(a) * k + Math.cos(a) * c, mz: Math.cos(a) * k - Math.sin(a) * c, sp: (dist > want + 2.5 ? 3.9 : 1.9) * d.speed };
  }
  follow(e, dt) {
    const danger = this.nearest(e, 3.2); if (this.level.mode !== 'escort') { const h = { x: 0, z: -1.2 }, dx = h.x - e.x, dz = h.z - e.z, d = D(dx, dz); if (danger) { const a = Math.atan2(danger.x - e.x, danger.z - e.z); this.turn(e, a, 3, dt); if (e.weapon === 'fan' && D(danger.x - e.x, danger.z - e.z) < 1.8 && e.ai.wait < 0) { e.ai.wait = 3; danger.post += 12; } return { mx: -Math.sin(a) * .6, mz: -Math.cos(a) * .6, sp: 1.6 }; } this.turn(e, d > .4 ? Math.atan2(dx, dz) : 0, 2, dt); return d > .4 ? { mx: dx / d, mz: dz / d, sp: 1.1 } : null; }
    this.turn(e, danger ? Math.atan2(danger.x - e.x, danger.z - e.z) : Math.PI, 3, dt); const foes = this.all.some((o) => o.alive && o.team === 1); this.walked = -(e.z - 1.4); return danger ? { mx: 0, mz: .5, sp: 1 } : { mx: -e.x * .3, mz: -1, sp: foes ? .35 : 1.5 };
  }

  // --- winning and losing -----------------------------------------------------------
  rules(dt) {
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0; if (this.over) return; const lv = this.level, foes = this.all.filter((e) => e.alive && e.team === 1);
    if (!this.player.alive) return this.end(false, 'You have fallen.'); if (this.vip && !this.vip.alive) return this.end(false, lv.vip === 'shogun' ? 'The shogun is dead.' : 'The emperor is dead.');
    if (lv.mode === 'points') { if (this.points >= lv.points) return this.end(true); if (this.lost >= lv.points) return this.end(false, 'Your opponents have more points.'); return; }
    if (lv.mode === 'battle') { while (foes.length < this.field && this.queue.length && this.time > (this.nextIn || 0)) { this.reinforce(); this.nextIn = this.time + .8; foes.push(1); } if (!foes.length && !this.queue.length) this.end(true); return; }
    if (lv.mode === 'escort') { const at = this.walked / this.path, due = Math.floor(at * (this.waves + .2)); if (!foes.length && this.wave < this.waves - 1 && due > this.wave) this.nextWave(); if (at >= 1 && !foes.length) this.end(true); return; }
    if (!foes.length) { this.pause -= dt; if (this.pause <= 0) { this.pause = 1.4; if (!this.nextWave()) this.end(true); } }
  }
  end(won, why = '') { this.over = { won, why }; this.overT = 0; for (const e of this.all) { e.guard = 0; if (e.state === 'attack') this.to(e, 'free'); } this.marks = []; this.shots = []; this.ev('over', { won, why }); }
  /** What the server needs to value the round. */
  report() { const p = this.player; return { won: !!this.over?.won, time: Math.round(this.time * 10) / 10, health: Math.max(0, Math.ceil((100 * p.hp) / p.max)), combo: this.best, parries: this.parries, kills: this.kills, taken: this.hitsTaken, vip: this.vip ? Math.max(0, Math.ceil((100 * this.vip.hp) / this.vip.max)) : 0 }; }
}
/** The same sum as on the server (internal/game). */
export function score(level, diff, r) {
  if (!r.won) return 0; const d = difficulty(diff), par = level.mode === 'battle' ? 150 : level.mode === 'mind' ? 90 : level.boss ? 170 : level.mode === 'escort' ? 120 : 75;
  const base = 500 + level.n * 60 + (level.boss ? 1500 : 0) + (level.n === 40 ? 5000 : 0); return Math.round((base + r.health * 8 + Math.max(0, Math.round((par - r.time) * 8)) + Math.min(r.combo, 40) * 15 + Math.min(r.parries, 40) * 25 + r.vip * 5) * d.score);
}
