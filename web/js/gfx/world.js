// Shows a fight: makes the figures, moves the camera, and answers every event
// of the simulation with light, dust and shake.
import * as T from '../../vendor/three.js';
import { Fighter, costume } from './fighter.js';
import { VIEWS, Giant } from './beasts.js';
import { buildStage, setStageBase } from './stage.js';
import { loadSurfaces, setTexBase, clothMaterial } from './surfaces.js';
import { setModelBase, loadModel, buildGeometry } from './model.js';
import { CAST } from './cast.js';
import { Fx } from './fx.js';
import { Post } from './post.js';
import { KINDS } from '../core/kinds.js';
import { wrap, clamp, lerp } from '../core/rng.js';
export { setTexBase, setModelBase, setStageBase };

export const QUALITY = { low: { scale: .62, shadow: 0, grass: 0, air: .35, lamps: 1, full: 1, bloom: false, samples: 0, surf: 256, fx: .5 }, medium: { scale: .85, shadow: 1024, grass: .45, air: .7, lamps: 2, full: 2, bloom: true, samples: 2, surf: 512, fx: .8 }, high: { scale: 1, shadow: 2048, grass: 1, air: 1, lamps: 4, full: 5, bloom: true, samples: 4, surf: 512, fx: 1 }, ultra: { scale: 1.5, shadow: 4096, grass: 1.6, air: 1.4, lamps: 5, full: 9, bloom: true, samples: 4, surf: 1024, fx: 1.3 } };
const V = (x, y, z) => new T.Vector3(x, y, z), _a = V(), _b = V();

export class World {
  constructor(canvas, opt) {
    this.opt = opt; this.q = QUALITY[opt.quality] || QUALITY.high; const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = this.q.shadow > 0; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false; this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(50, 1, .08, 900); this.cam.position.set(0, 2, 6); this.views = new Map(); this.shake = 0; this.yaw = Math.PI; this.look = V(0, 1.2, 0); this.pos = V(0, 2.4, 7); this.kick = 0; this.zoom = 0; this.ex = 1; this.listeners = []; this.resize();
  }
  resize() { const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), px = Math.min(devicePixelRatio || 1, 2) * this.q.scale * (this.opt.scale || 1), cap = this.opt.quality === 'ultra' ? 3840 * 2160 : this.opt.quality === 'high' ? 2560 * 1440 : 1920 * 1080, p = Math.min(px, Math.sqrt(cap / (w * h))); this.r.setPixelRatio(p); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const s = this.r.getDrawingBufferSize(new T.Vector2()); this.post?.size(s.x, s.y); }
  on(f) { this.listeners.push(f); }
  tell(e) { for (const f of this.listeners) f(e); }

  async load(level, fight, onProgress = () => {}) {
    this.clear(); const q = this.q; let done = 0; const tick = (p) => p.then((v) => { onProgress(++done / total); return v; }); await loadSurfaces(q.surf, Math.min(8, this.r.capabilities.getMaxAnisotropy()));
    const kinds = new Set(level.foes ? level.foes.concat(level.allies || []).map((f) => f[0]) : []), jobs = [...kinds].map((k) => { const d = KINDS[k], full = d.boss || this.fullFor(level, k); return costume(d.cast, !full); }); const total = jobs.length + 3; this.fight = fight; this.level = level;
    const [stage] = await Promise.all([tick(buildStage(this.r, this.scene, level, q)), ...jobs.map(tick), tick(costume(fight.player.def.cast))]); this.stage = stage; this.fx = new Fx(this.scene, { blood: this.opt.blood, amount: q.fx }); if (!this.post) this.post = new Post(this.r, this.scene, this.cam, { bloom: q.bloom && this.opt.bloom !== false, samples: q.samples }); this.post.u.uExp.value = stage.exposure; this.post.u.uBright.value = this.opt.brightness || 1; this.post.u.uSat.value = this.opt.saturation ?? 1.08; this.resize();
    if (level.foes?.some(([k]) => k === 'orochi')) { const m = await loadModel('orochi_body'), mat = clothMaterial(CAST.orochi.palette); this.body = new T.Mesh(buildGeometry(m.meshes.map((x) => ({ m: x })), { skinned: false }), mat); this.body.position.set(0, -1.6, -fight.R * .55 - 8.5); this.body.scale.setScalar(1.25); this.body.receiveShadow = true; this.scene.add(this.body); }
    await Promise.all(fight.all.map((e) => this.make(e))); this.t = 0; this.pull = 0; this.yaw = Math.PI; this.snap = true; this.sync(0, 1); this.camera(0); onProgress(1);
    try { await Promise.race([this.r.compileAsync(this.scene, this.cam), new Promise((k) => setTimeout(k, 9000))]); } catch { /* compiled while drawing */ }
  }
  fullFor(level, k) { const n = level.foes ? Math.max(...level.foes.map((f) => f[1])) : 1; if (level.mode === 'battle') return k === 'general' && this.q.full > 1; return KINDS[k].rig || n <= this.q.full; }
  make(e) {
    if (this.views.has(e.id)) return this.views.get(e.id).job; const o = { e, s: {}, v: null, px: e.x, pz: e.z, py: e.y, pf: e.face }; const d = e.def, lo = !e.isPlayer && !e.vip && e.kind in KINDS && !d.boss && !this.fullFor(this.level, e.kind); const M = d.boss === 'giant' ? Giant : VIEWS[d.rig]; o.job = (M ? M.make(d.cast, null, { lo }) : Fighter.make(d.cast, e.weapon, { lo, palette: d.pal, wet: this.stage?.storm ? 1 : 0 })).then((v) => { if (this.views.get(e.id) !== o) { v.dispose(); return; } v.scale = d.scale || 1; o.v = v; this.scene.add(v.root); this.feed(o, 0, 1); }); this.views.set(e.id, o); return o.job;
  }
  clear() { for (const o of this.views.values()) o.v?.dispose(); this.views.clear(); this.fx?.dispose(); this.fx = null; this.stage?.dispose(); this.stage = null; if (this.body) { this.body.removeFromParent(); this.body.geometry.dispose(); this.body = null; } }
  dispose() { this.clear(); this.post?.dispose(); this.r.dispose(); }

  /** Remember where everybody was before the next step of the simulation. */
  before() { for (const o of this.views.values()) { const e = o.e; o.px = e.x; o.pz = e.z; o.py = e.y; o.pf = e.face; } }
  feed(o, dt, k) {
    const e = o.e, d = e.def, f = this.fight, jump = Math.hypot(e.x - o.px, e.z - o.pz) > 2, L = (a, b) => (jump ? b : lerp(a, b, k)), x = L(o.px, e.x), z = L(o.pz, e.z), y = L(o.py, e.y), face = o.pf + wrap(e.face - o.pf) * k, t = e.tgt, w = this.stage?.S.sky.wind || .5, act = this.acting?.[e.id]; const s = o.s; o.x = x; o.y = y; o.z = z;
    Object.assign(s, { x, y, z, face, vx: e.vx || 0, vz: e.vz || 0, state: e.state, stT: e.t, ph: e.ph || 0, keys: null, move: null, guard: e.guard, stance: e.stance || null, fallDir: e.dir, fallKind: e.fall, hurt: e.hurtT > 0, hurtDir: o.hd || 0, hurtK: o.hk || 5, wind: [w * 9, 0, w * 5], crouch: 0, lean: 0, sheathed: false, calm: false, kneel: 0, mood: null, look: null, nod: 0 });
    if (e.state === 'attack' && e.move) { s.keys = e.move.keys; s.move = e.move.name; } else if (e.state === 'leap') { s.move = 'leap'; s.ph = Math.min(2.9, e.t / e.T); } else if (e.state === 'dodge') { s.crouch = .24 * Math.sin(Math.min(1, e.t / .36) * Math.PI); } else if (e.state === 'drop') { s.stance = 'jodan'; s.crouch = .1; } else if (e.state === 'stun') s.lean = -.12 * Math.max(0, 1 - e.t * 3);
    if (t && e.alive) { const q = t.spot || t; s.look = [q.x, t.def.boss ? (t.hy || 1) + .3 : 1.5 * (t.def.scale || 1) + (t.y || 0), q.z]; } if (e.vip) { s.calm = true; if (e.weapon === 'none') s.stance = 'rest'; }
    if (f.over && e.alive && !d.boss && !d.monster) { const won = (e.team === 0) === f.over.won; if (won && f.overT > .8) { s.calm = true; s.sheathed = !!CAST[d.cast].saya && f.overT > 1.6; s.stance = this.level.weapon === 'fists' ? 'rest' : 'relaxed'; s.mood = { angry: 0, smile: .6, shout: 0 }; } }
    if (d.boss || d.rig === 'spider') { s.pitch = e.pitch; s.jaw = e.jaw; s.e = e; s.ground = clamp((3.4 - e.y) / 1.8, 0, 1); s.eye = this.shot ? null : this.pos; s.move = d.rig === 'spider' ? s.move : ['prowl', 'open'].includes(e.state) ? 1 : 0; if (d.boss === 'orochi') s.base = [e.home.x * .52, 1.0, -f.R * .55 - 8.2]; if (d.boss === 'giant') s.rise = o.rise ?? 1; }
    if (!e.alive && !d.boss) { o.gone = (o.gone || 0) + dt; const at = d.monster ? 1.8 : 5; if (o.gone > at) s.fade = Math.min(1, (o.gone - at) / 1.3); if (o.gone > at + 1.4 && !e.isPlayer) { o.v.dispose(); this.views.delete(e.id); return; } } else if (!e.alive && d.boss) { o.gone = (o.gone || 0) + dt; s.fade = clamp((o.gone - 2.4) / 2.2, 0, 1); }
    if (f.film) Object.assign(s, { calm: !!e.calm, kneel: e.kneel || 0, sit: e.sit || 0, sheathed: !!e.sheathed, mood: e.mood || null, look: e.look || null, nod: e.nod || 0 });
    if (act) Object.assign(s, act); o.v.update(s, dt);
    if (!this.fx || d.boss || !dt) return; const on = e.state === 'attack' && e.ph > .82 && e.ph < 2.12 && !e.move?.proj ? 1 : 0; if (o.v.tip && (e.w?.model || d.monster || on)) this.fx.trail(e.id, [...o.v.base], [...o.v.tip], on * (e.w?.model ? 1 : .55), e.move?.special ? [3.4, 2.2, .8] : e.isPlayer ? [1.5, 1.7, 2.1] : [1.5, 1.2, 1.0]);
    for (const n of 'lr') if (o.v.feet?.[n].landed) { o.v.feet[n].landed = false; const sp = Math.hypot(e.vx, e.vz); if (sp > 1.2) { const q = o.v.feet[n].p; if (!this.stage.inside && Math.random() < .5) this.fx.dust(q[0], q[2], 1, this.soil(), .16 + sp * .03); this.tell({ type: 'step', id: e.id, x: q[0], z: q[2], v: sp, scale: d.scale }); } }
  }
  soil() { const p = this.level.place; return p.startsWith('snow') ? [.8, .84, .9] : p === 'volcano' || p === 'cave' ? [.12, .1, .1] : ['court', 'garden', 'roof'].includes(p) ? [.5, .5, .48] : [.36, .29, .21]; }

  events(list) {
    const fx = this.fx; for (const e of list) {
      const o = e.id && this.views.get(e.id), by = e.by && this.views.get(e.by); switch (e.type) {
        case 'hit': { if (o) { o.hd = e.a; o.hk = e.heavy ? 8 : 5; o.v?.flash(...(o.e.isPlayer ? [.42, .04, .03] : [.30, .27, .24])); } if (e.blunt) { fx.sparks(e.x, e.y, e.z, 8, [1.6, 1.4, 1.1], 3); fx.dust(e.x, e.z, 4, [.6, .56, .5], .25, e.y); } else if (e.fire) fx.sparks(e.x, e.y, e.z, 16, [5, 1.6, .3], 4); else if (o?.e.kind === 'giant') { fx.sparks(e.x, e.y, e.z, 12); fx.dust(e.x, e.z, 8, [.7, .66, .55], .5, e.y); } else fx.cut(e.x, e.y, e.z, e.a, e.heavy, e.crit); if (o?.e.isPlayer) { this.hurt = 1; this.shake = Math.max(this.shake, .30); } else if (by?.e.isPlayer) { this.shake = Math.max(this.shake, e.crit ? .32 : e.heavy ? .22 : .09); this.kick = e.heavy || e.crit ? .5 : .15; } break; }
        case 'block': if (e.bamboo || e.bare) { fx.sparks(e.x, e.y, e.z, 6, [1.5, 1.3, .8], 3); } else fx.sparks(e.x, e.y, e.z, e.heavy ? 26 : 14); if (o?.e.isPlayer) this.shake = Math.max(this.shake, .1); break;
        case 'parry': fx.sparks(e.x, e.y, e.z, 34, e.shot ? [4, 4, 5] : [6, 4.2, 1.8], 8); fx.emit({ x: e.x, y: e.y, z: e.z, s: .4, s1: 2.6, life: .22, c: [2.4, 2.0, 1.3], k: 0, a: .6 }); this.shake = Math.max(this.shake, o?.e.isPlayer ? .2 : .06); this.kick = Math.max(this.kick, o?.e.isPlayer ? .4 : 0); break;
        case 'broken': fx.ring(e.x, e.z, 2, [2.4, 1.4, .4]); fx.sparks(e.x, 1.3, e.z, 24, [6, 4, 1], 7); this.shake = Math.max(this.shake, .2); break;
        case 'slam': case 'bones': fx.slam(e.x, e.z, e.r || 1.5, this.soil()); this.shake = Math.max(this.shake, e.r > 2 ? .5 : .28); break;
        case 'bolt': fx.bolt(e.x, e.z); this.flash = 1; this.shake = Math.max(this.shake, .4); break;
        case 'special': if (o) { fx.ring(o.x, o.z, 3, [3, 2, .7]); fx.burst(30, () => ({ x: o.x + (Math.random() - .5), y: Math.random() * 1.6, z: o.z + (Math.random() - .5), vy: 1.5 + Math.random() * 2, s: .05, life: .7, c: [4, 2.4, .6], k: 1 })); this.kick = .8; } break;
        case 'dodge': if (!this.stage.inside) fx.dust(e.x, e.z, 5, this.soil(), .3); break; case 'land': fx.dust(e.x, e.z, e.soft ? 8 : 24, this.soil(), e.soft ? .35 : 1); break; case 'gust': fx.burst(26, () => { const a = (e.a || 0) + (Math.random() - .5) * .9, v = 6 + Math.random() * 7; return { x: e.x, y: .3 + Math.random() * 1.8, z: e.z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, s: .3, s1: 1.1, life: .8, drag: 1, c: [.7, .74, .76], k: 3, add: 0, a: .3 }; }); break;
        case 'evade': this.slowT = .5; break; case 'die': if (o?.e.def.monster && !e.boss) fx.burst(20, () => ({ x: e.x + Math.random() - .5, y: .4 + Math.random() * 1.6, z: e.z + Math.random() - .5, vy: .7 + Math.random(), s: .3, s1: 1, life: 1.6, c: [.12, .08, .16], k: 3, add: 0, a: .5 })); if (e.boss) { this.shake = .7; fx.ring(e.x, e.z, 7, [4, 2.4, 1]); this.flash = .6; } break;
        case 'warn': if (o) { this.tell({ type: 'danger', id: e.id }); } break; case 'roar': this.shake = Math.max(this.shake, .35); break; case 'splash': break; default:
      } this.tell(e);
    }
  }
  /** Draws the state between two steps. k: how far between them. */
  sync(dt, k = 1) {
    const f = this.fight; if (!f) return; this.t = (this.t || 0) + dt; const slow = f.slow > 0 ? .3 : 1, h = f.freeze > 0 ? dt * .05 : dt * slow; for (const e of f.all) if (!this.views.has(e.id) && (e.alive || e.def.boss)) this.make(e); for (const o of [...this.views.values()]) if (o.v) this.feed(o, h, k);
    for (const o of this.views.values()) { const e = o.e; if (o.v?.mouth && e.breathing) this.fx.fire(o.v.mouth, o.v.dir, e.def.breath === 'bolt', h); else if (o.v?.mouth && e.glow > .05 && Math.random() < .7) { const m = o.v.mouth; this.fx.emit({ x: m[0], y: m[1], z: m[2], vy: .4, s: .5 * e.glow, s1: .1, life: .25, c: e.def.breath === 'bolt' ? [.6, 1.2, 3.4] : [3, 1, .2] }); } if (e.isPlayer && e.ki >= 100 && e.alive && Math.random() < .5) this.fx.emit({ x: o.x + (Math.random() - .5) * .6, y: .2 + Math.random() * 1.2, z: o.z + (Math.random() - .5) * .6, vy: 1, s: .03, life: .6, c: [3.4, 2, .5], k: 1 }); }
    this.fx.warn(f.marks); this.fx.missiles(f.shots, h); this.fx.update(h);
  }
  /** mode: chase, side, top, first; or a film shot {pos, at, fov}. */
  camera(dt) {
    const f = this.fight, me = this.views.get(f.player.id); if (!me) return; const P = _a.set(me.x ?? f.player.x, me.y || 0, me.z ?? f.player.z), t = f.over ? null : f.target ? f.player.tgt : f.foe, T0 = t && t.alive && (t.spot || t), mode = this.opt.camera || 'chase', cam = this.cam, S = this.stage; let pos = this.want ||= V(), at = this.aim ||= V(), fov = this.opt.fov || 52, rate = 5;
    if (this.shot) { const s = this.shot; cam.position.copy(s.pos); cam.fov = s.fov || 40; cam.up.set(0, 1, 0); cam.lookAt(s.at); cam.near = .08; cam.updateProjectionMatrix(); this.pos.copy(s.pos); this.look.copy(s.at); this.snap = true; this.finish(dt, P); return; }
    const d = T0 ? Math.hypot(T0.x - P.x, T0.z - P.z) : 5, big = t?.def.boss ? 1 : 0, ty = big ? Math.min(4.5, (t.hy || 1.5)) : 1.1 * (t?.def.scale || 1); const w = T0 ? Math.atan2(T0.x - P.x, T0.z - P.z) : this.yaw; const turn = f.mind ? 0 : wrap(w - this.yaw); const dead = mode === 'chase' ? .28 : 0; if (Math.abs(turn) > dead && !f.over) this.yaw = wrap(this.yaw + (turn - Math.sign(turn) * dead) * (1 - Math.exp(-(d < 1.5 ? .8 : 2.6) * dt))); if (this.spin) this.yaw = wrap(this.yaw + this.spin * dt * 2.4); if (f.level.mode === 'escort' && !T0) this.yaw = wrap(this.yaw + wrap(Math.PI - this.yaw) * dt * 1.5); const Y = this.yaw + (f.over ? (f.overT || 0) * .16 : 0), sx = Math.sin(Y), cz = Math.cos(Y), pt = innerWidth < innerHeight ? 1.35 : 1;
    if (mode === 'first' && !f.over) { const h = me.v?.sk; pos.set(P.x + sx * .10, 1.60 + (h ? (h.p[h.i.head][1] - me.v.P[h.i.head][1]) * .8 : 0), P.z + cz * .10); at.set(P.x + sx * 4, T0 ? lerp(1.35, ty, .6) : 1.4, P.z + cz * 4); if (T0) at.lerp(_b.set(T0.x, ty + .2, T0.z), .5); rate = 26; fov = 72; }
    else if (mode === 'side' && !f.over) { const m = T0 ? .5 : 0, mx = P.x + ((T0?.x ?? P.x) - P.x) * m, mz = P.z + ((T0?.z ?? P.z) - P.z) * m, r = clamp(d * .95 + 2.9 + big * 3, 3.6, 11) * pt; pos.set(mx + cz * r, 1.55 + r * .06, mz - sx * r); at.set(mx, 1.05 + big * 1.1, mz); fov = 42; }
    else if (mode === 'top' && !f.over) { const r = 9.5 * pt + big * 3; pos.set(P.x - sx * r * .5, r, P.z - cz * r * .5); at.set(P.x + sx * 1.5, .4, P.z + cz * 1.5); fov = 46; }
    else { const r = (f.mind ? 2.9 : 3.35 + clamp(d - 3, 0, 5) * .22 + big * 1.7 + (this.level.mode === 'battle' ? 1.2 : 0)) * pt - this.zoom * .5, o = f.mind ? 1.25 : .62; pos.set(P.x - sx * r - cz * o, (f.mind ? 1.6 : 1.85) + (r - 3.35) * .28, P.z - cz * r + sx * o); at.set(P.x + sx * 1.6, 1.18, P.z + cz * 1.6); if (T0) at.lerp(_b.set(T0.x, ty, T0.z), clamp(.52 - (d - 3) * .02, .3, .55)); if (f.over) { at.set(P.x, 1.15, P.z); } }
    if (S?.inside && mode !== 'top') { const q = S.inside; if (q.round) { const l = Math.hypot(pos.x, pos.z); if (l > q.w) { pos.x *= q.w / l; pos.z *= q.w / l; } } else { pos.x = clamp(pos.x, -q.w, q.w); pos.z = clamp(pos.z, -q.d, q.d); } pos.y = Math.min(pos.y, q.h); } if (S && !S.S.noGround) pos.y = Math.max(pos.y, S.h(pos.x, pos.z) + .5);
    const e = this.snap ? 1 : 1 - Math.exp(-rate * dt), e2 = this.snap ? 1 : 1 - Math.exp(-(rate + 3) * dt); this.snap = false; this.pos.lerp(pos, e); this.look.lerp(at, e2); this.kick *= Math.exp(-7 * dt); cam.position.copy(this.pos); cam.up.set(0, 1, 0); cam.lookAt(this.look); cam.fov = lerp(cam.fov, fov - this.kick * 7, Math.min(1, dt * 12 + (dt ? 0 : 1))); cam.near = mode === 'first' && !f.over ? .32 : .08; cam.updateProjectionMatrix(); this.finish(dt, P);
  }
  finish(dt, P) {
    const cam = this.cam, a = this.opt.shake === false ? 0 : this.shake; if (a > .002) { const t = this.t * 42; cam.position.x += Math.sin(t * 1.1) * a * .11; cam.position.y += Math.sin(t * 1.7 + 1) * a * .10; cam.rotation.z += Math.sin(t * 1.3 + 2) * a * .018; } this.shake *= Math.exp(-6.5 * dt); const focus = this.shot ? this.shot.at : P; const feet = []; for (const o of this.views.values()) if (o.e.alive && feet.length < 6) feet.push([o.x, o.z]);
    if (this.stage?.update(dt, focus, cam.position, feet, this.flash)) this.tell({ type: 'thunder' }); this.flash = 0; const u = this.post.u, pl = this.fight.player; this.hurt = Math.max(0, (this.hurt || 0) - dt * 1.8); this.slowT = Math.max(0, (this.slowT || 0) - dt); u.uHurt.value = Math.max(this.hurt * .5, pl.alive && pl.hp < pl.max * .25 ? .32 + .16 * Math.sin(this.t * 5) : 0); u.uSlow.value = lerp(u.uSlow.value, this.fight.slow > 0 || this.slowT > 0 ? 1 : 0, Math.min(1, dt * 10)); u.uFade.value = this.fade || 0;
  }
  draw(dt) { this.r.info.reset(); if (this.stage) this.post.render(dt); }
  /** Where a figure's head is on the screen, 0..1; null when behind. */
  screen(id, up = 0) { const o = this.views.get(id); if (!o?.v) return null; const d = o.e.def, y = d.boss ? (o.e.hy || 2) + .9 : (o.y || 0) + (1.86 + up) * (d.scale || 1); _a.set(d.boss ? o.e.hx : o.x, y, d.boss ? o.e.hz : o.z).project(this.cam); return _a.z > 1 ? null : { x: _a.x * .5 + .5, y: .5 - _a.y * .5 }; }
}
