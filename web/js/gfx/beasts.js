// The creatures without a human shape: dragons, the serpent's necks, the
// spider, and the giant skeleton that climbs out of the ground.
import * as T from '../../vendor/three.js';
import { clothMaterial, eyeMaterial, skinMaterial } from './surfaces.js';
import { CAST } from './cast.js';
import { Fighter, costume, skinned } from './fighter.js';
import * as R from './rig.js';
const { add, sub, mul, mad, dot, len, cross, unit, mix, qmul, qinv, rot, slerp, axis, frame, euler, basis } = R;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, UP = [0, 1, 0];

class Beast {
  constructor(name, cos) {
    const c = CAST[name]; this.name = name; this.root = new T.Group(); this.sk = new R.Skeleton(cos.bones); this.mats = []; this.scale = 1; this.time = Math.random() * 9; this.tip = [0, 0, 0]; this.base = [0, 0, 0];
    for (const [k, g] of Object.entries(cos.geo)) { const m = skinned(g, k === 'eye' ? eyeMaterial(c.eye || 'eye_oni', 2.2) : k === 'skin' ? skinMaterial(c.skin) : clothMaterial(c.palette, { rim: 1.2 }), this.sk); this.root.add(m); this.mats.push(m.material); }
  }
  flash(r, g, b) { this.fl = [r, g, b, 1]; }
  looks(s, dt) { if (this.fl) { this.fl[3] -= dt * 6; const k = Math.max(0, this.fl[3]); for (const q of this.mats) q.userData.u?.uFlash.value.setRGB(this.fl[0] * k, this.fl[1] * k, this.fl[2] * k); if (k <= 0) this.fl = null; } if (s.fade !== undefined) for (const q of this.mats) if (q.userData.u?.uFade) q.userData.u.uFade.value = s.fade; }
  dispose() { this.sk.dispose(); this.mats.forEach((m) => m.dispose()); this.root.removeFromParent(); }
}
/** Rotation of a thing that points along +z to d, upright as far as possible. */
const facing = (d, up = UP) => { const z = unit(d); let x = cross(up, z); x = len(x) < .05 ? [1, 0, 0] : unit(x); return basis(x, cross(z, x), z); };

/** The sideways direction of a joint that points along z. A body that hangs straight down or curls over has no "up", so the joint before it decides. */
const across = (up, last, side, z) => { let x = cross(up, z); if (len(x) < .2) x = cross(last, z); if (len(x) < .2) x = mad(side, z, -dot(side, z)); return unit(x); };

/** Head, jaw and whiskers, the same for dragons and serpents. All in root space (world / scale). */
function headPose(b, s, H, q, dt) {
  const sk = b.sk, i = sk.i; sk.q[i.head] = q; sk.p[i.head] = H; sk.set(i.jaw, qmul(q, axis(1, 0, 0, (s.jaw || 0) * .85)));
  for (const f of 'lr') { const x = f === 'l' ? 1 : -1; let a = q; for (let n = 1; n < 4; n++) { a = qmul(a, euler(x * (.12 * Math.sin(b.time * 2.1 + n * 1.1 + x) - .10), .16 * Math.sin(b.time * 1.7 + n * .9) + .05, 0)); sk.set(i[`wh${n}_${f}`], a); } } void dt;
}

export class Dragon extends Beast {
  static async make(name, _w, { lo = false } = {}) { return new Dragon(name, await costume(name, lo)); }
  constructor(name, cos) { super(name, cos); this.N = 30; this.step = .46; this.legs = {}; for (const e of 'fh') for (const f of 'lr') this.legs[e + f] = new R.Limb(this.sk, `${e}a_${f}`, `${e}b_${f}`, `${e}c_${f}`); }
  /** s: x y z = the head, face, pitch, jaw, ground (0..1), state */
  update(s, dt) {
    this.time += dt; const S = this.scale, sk = this.sk, i = sk.i, H = [s.x / S, s.y / S, s.z / S], d = [Math.sin(s.face) * Math.cos(s.pitch || 0), Math.sin(s.pitch || 0), Math.cos(s.face) * Math.cos(s.pitch || 0)]; this.root.scale.setScalar(S);
    const dead = s.state === 'dead' ? sm(s.stT / 1.4) : 0; if (dead) H[1] = H[1] + (.34 - H[1]) * dead; const q = qmul(facing(d), axis(0, 0, 1, dead * 1.2 + Math.sin(this.time * .9) * .06)), n = this.N + 1, L = this.step;
    if (!this.c || len(sub(this.c[0], H)) > 6) { this.c = []; for (let k = 0; k < n; k++) { const a = k * .16; this.c.push(add(H, [-d[0] * k * L + Math.sin(a) * 1.4 * d[2], Math.min(2.5, k * .12) * (s.y > 3 ? 1 : 0), -d[2] * k * L - Math.sin(a) * 1.4 * d[0]])); } }
    // each joint is drawn behind the one before it; close to the head the neck follows the gaze
    const eye = s.eye && [s.eye.x / S, s.eye.y / S, s.eye.z / S]; // the body keeps clear of the viewer
    const c = this.c; c[0] = add(H, rot(q, [0, 0, -.10])); const g = s.ground || 0;
    for (let k = 1; k < n; k++) {
      const want = k < 7 ? unit(add(mul(rot(q, [0, 0, -1]), (7 - k) * .16), [0, k > 1 ? .10 * g : 0, 0])) : [0, 0, 0]; let r = add(sub(c[k], c[k - 1]), mul(want, L * .5)); const prev = k > 1 ? unit(sub(c[k - 1], c[k - 2])) : rot(q, [0, 0, -1]); r = unit(r); const bend = dot(r, prev); if (bend < .80) r = unit(add(mul(prev, .55), mul(r, .8)));
      let p = mad(c[k - 1], r, L); const floor = .42 + .05 * Math.sin(k); const arch = g * (k > 4 && k < 25 ? .55 + .35 * Math.sin(k * .75 + this.time * .6) : 0) * (1 - dead); const goal = g > .02 || dead ? Math.max(floor * (k > 25 ? .6 : 1), arch) : null; if (goal !== null) p[1] += (goal - p[1]) * Math.min(1, dt * 3) * Math.max(g, dead); if (eye && k > 8) { const o = sub(p, eye), l = len(o), room = 3.4 + Math.max(0, k - 24) * .3; if (l < room) p = mad(p, unit(l < .1 ? [0, 1, 0] : [o[0], Math.max(o[1], .3), o[2]]), (room - l) * Math.min(1, dt * 9)); } if (p[1] < floor * .8) p[1] = floor * .8; p = mad(c[k - 1], unit(sub(p, c[k - 1])), L); c[k] = p;
    }
    const wave = (1 - dead) * (.10 + .10 * (1 - g)), w = c.map((p, k) => { const t = unit(sub(c[Math.max(0, k - 1)], c[Math.min(n - 1, k + 1)])), sd = unit(cross(UP, t)), a = wave * Math.min(1, k / 8) * 2.2; return add(p, add(mul(sd, Math.sin(this.time * 3.2 - k * .42) * a), [0, Math.cos(this.time * 2.3 - k * .36) * a * .6 * (1 - g), 0])); });
    headPose(this, s, H, q, dt); let last = rot(q, UP), side = rot(q, [1, 0, 0]);
    for (let k = 0; k < this.N; k++) { const j = i[`b${k}`], t = unit(sub(w[k], w[k + 1])), roll = dead * 1.1; let up = add(mul(last, .5), mul(UP, .5)); if (roll) up = rot(axis(...t, .25 * roll), up); const z = t; const x = side = across(up, last, side, z); sk.q[j] = basis(x, cross(z, x), z); sk.p[j] = w[k]; last = cross(z, x); }
    for (const [e, k] of [['f', 6], ['h', 17]]) for (const f of 'lr') { const x = f === 'l' ? 1 : -1, B = i[`b${k}`], bq = sk.q[B]; sk.set(i[`${e}a_${f}`], bq); const A = sk.p[i[`${e}a_${f}`]], air = add(A, rot(bq, [x * .35, -.42 + .1 * Math.sin(this.time * 3 + k + x), -.5])), F = add(A, rot(bq, [x * .42, 0, .15])); const st = this.time * 2.2 + (x > 0) * Math.PI + k; F[1] = .12 + Math.max(0, Math.sin(st)) * .10 * (s.move || 0); F[0] += rot(bq, [0, 0, 1])[0] * Math.cos(st) * .15 * (s.move || 0); const near = clamp((1.7 - A[1]) * 2, 0, 1) * Math.max(g, .0) * (1 - dead); const t = mix(air, F, near); if (t[1] < .1) t[1] = .1; this.legs[e + f].reach(t, rot(bq, [x * .8, .35, -.8])); sk.q[i[`${e}c_${f}`]] = slerp(bq, axis(0, 1, 0, s.face + x * .3), near); sk.set(i[`${e}t_${f}`], sk.q[i[`${e}c_${f}`]]); }
    sk.write(); this.looks(s, dt); this.mouth = mul(add(H, rot(q, [0, -.05, .95])), S); this.dir = rot(q, [0, 0, 1]); this.tip = this.mouth; this.nodes = w;
  }
}

export class Serpent extends Beast {
  static async make(name, _w, { lo = false } = {}) { return new Serpent(name, await costume('orochi', lo)); }
  /** s: the head, plus root = where the neck leaves the body. */
  update(s, dt) {
    this.time += dt; const S = this.scale, sk = this.sk, i = sk.i, L = .5; this.root.scale.setScalar(S); const dead = s.state === 'dead' ? sm(s.stT / 1.3) : 0, H = [s.x / S, s.y / S + (.32 - s.y / S) * dead, s.z / S], pt = (s.pitch || 0) * (1 - dead), d = [Math.sin(s.face) * Math.cos(pt), Math.sin(pt), Math.cos(s.face) * Math.cos(pt)], q = qmul(facing(d), axis(0, 0, 1, dead * 1.4)), B = mul(s.base, 1 / S), D = len(sub(B, H));
    const back = add(H, add(mul(d, -Math.min(3, D * .38)), [0, (H[1] < 1.6 ? 1.3 : .2) * (1 - dead), 0])), up = add(B, [(H[0] - B[0]) * .1, Math.max(2.6, D * .30) * (1 - dead * .8), 1.2 + D * .1]); const pts = []; const bz = (t) => { const a = 1 - t; return [0, 1, 2].map((k) => a * a * a * H[k] + 3 * a * a * t * back[k] + 3 * a * t * t * up[k] + t * t * t * B[k]); }; for (let k = 0; k <= 40; k++) pts.push(bz(k / 40)); for (let k = 1; k < 24; k++) pts.push([B[0], B[1] - k * .4, B[2] - k * .15]);
    const w = [add(H, rot(q, [0, 0, -.1]))]; let seg = 0, p = w[0], total = 0; for (let k = 1; k <= 40; k++) total += len(sub(pts[k], pts[k - 1])); const st = Math.max(L, total / 15.2); while (w.length < 17 && seg < pts.length - 1) { let need = st; while (seg < pts.length - 1) { const e = sub(pts[seg + 1], p), l = len(e); if (l >= need) { p = mad(p, e, need / l); break; } need -= l; p = pts[++seg]; } w.push(p); } while (w.length < 17) w.push(add(w.at(-1), [0, -.5, 0]));
    for (let k = 2; k < 14; k++) { const t = unit(sub(w[k - 1], w[k + 1])), sd = unit(cross(UP, t)), a = .16 * Math.min(1, k / 5) * (1 - dead) * (14 - k) / 10; w[k] = add(w[k], mul(sd, Math.sin(this.time * 1.9 - k * .55) * a)); }
    headPose(this, s, H, q, dt); let last = rot(q, UP), side = rot(q, [1, 0, 0]); for (let k = 0; k < 16; k++) { const j = i[`b${k}`], z = unit(sub(w[k], w[k + 1])); const x = side = across(last, last, side, z); sk.q[j] = basis(x, cross(z, x), z); sk.p[j] = w[k]; last = unit(add(cross(z, x), mul(UP, .08))); }
    sk.write(); this.looks(s, dt); this.mouth = mul(add(H, rot(q, [0, -.05, .95])), S); this.dir = d; this.tip = this.mouth;
  }
}

export class Spider extends Beast {
  static async make(name, _w, { lo = false } = {}) { return new Spider(name, await costume(name, lo)); }
  constructor(name, cos) { super(name, cos); this.legs = []; for (let n = 0; n < 4; n++) for (const f of 'lr') { const l = new R.Limb(this.sk, `leg${n}a_${f}`, `leg${n}b_${f}`, `leg${n}c_${f}`); this.legs.push({ n, f, x: f === 'l' ? 1 : -1, l, t: 1, foot: this.sk.rest[this.sk.i[`leg${n}t_${f}`]], shin: sub(this.sk.rest[this.sk.i[`leg${n}t_${f}`]], this.sk.rest[this.sk.i[`leg${n}c_${f}`]]) }); } this.h = 0; }
  update(s, dt) {
    this.time += dt; const S = this.scale, sk = this.sk, i = sk.i, q = axis(0, 1, 0, s.face), o = [s.x, s.y || 0, s.z], toW = (v) => add(o, mul(rot(q, v), S)), toL = (v) => mul(rot(qinv(q), sub(v, o)), 1 / S), ph = s.move ? s.ph : -1, m = s.move, air = o[1] > .1; this.root.position.set(...o); this.root.quaternion.set(...q); this.root.scale.setScalar(S);
    const dead = s.state === 'dead' ? sm(s.stT / 1.1) : 0, brk = s.state === 'broken' ? 1 : 0, wind = ph < 0 ? 0 : ph < 1 ? sm(ph) : ph < 2 ? 1 - sm((ph - 1) * 2) : 0, hit = ph < 1 ? 0 : ph < 2 ? sm((ph - 1) * 2) : 1 - sm(ph - 2);
    let y = .95 + .03 * Math.sin(this.time * 2.4) - brk * .5 - dead * .55, pit = 0, fz = 0; if (m === 'bite') { pit = -wind * .55 + hit * .35; fz = -wind * .5 + hit * .7; y += wind * .25 - hit * .25; } else if (m === 'web') pit = wind * .4 - hit * .3; else if (m === 'leap') { y -= ph >= 0 && ph < .3 ? .35 : 0; pit = air ? -.2 : 0; } else if (m) pit = -wind * .25 + hit * .1; if (s.hurt) pit -= .12; this.y = (this.y ?? y) + (y - (this.y ?? y)) * Math.min(1, dt * 14); this.pi = (this.pi || 0) + (pit - (this.pi || 0)) * Math.min(1, dt * 16);
    const bq = qmul(euler(0, this.pi, 0), axis(0, 0, 1, dead * 2.7)); sk.q[i.body] = bq; sk.p[i.body] = [0, this.y, fz]; sk.set(i.abdomen, qmul(bq, euler(.08 * Math.sin(this.time * 1.3), -.12 + .05 * Math.sin(this.time * 1.9) - (m === 'web' ? wind * .8 : 0) + (m === 'bite' ? wind * .4 : 0), 0))); sk.set(i.head, qmul(bq, euler(.1 * Math.sin(this.time * 1.7), .05, 0))); for (const f of 'lr') sk.set(i[`fang_${f}`], qmul(sk.q[i.head], euler((f === 'l' ? 1 : -1) * (.08 + wind * .3), -(m === 'bite' ? wind * .9 - hit * .5 : .1 * Math.sin(this.time * 6)), 0)));
    for (const [k, G] of this.legs.entries()) {
      const { n, f, x } = G, home = toW([G.foot[0], 0, G.foot[2]]); home[0] += (s.vx || 0) * .16; home[2] += (s.vz || 0) * .16; home[1] = o[1]; if (!G.p || len(sub(G.p, home)) > 3 * S) { G.p = home; G.t = 1; } const other = (k >> 1) % 2 === (f === 'l' ? 0 : 1); const busy = this.legs.some((g, j) => ((j >> 1) % 2 === (g.f === 'l' ? 0 : 1)) !== other && g.t < .6); if (G.t >= 1 && len(sub(G.p, home)) > .28 * S && !busy) { G.t = 0; G.s = G.p; } if (G.t < 1) { G.t = Math.min(1, G.t + dt / .16); const a = sm(G.t); G.w = add(mix(G.s, home, a), [0, Math.sin(G.t * Math.PI) * .32 * S, 0]); if (G.t >= 1) G.p = home; } else G.w = G.p;
      let t = toL(G.w); if (air) t = [G.foot[0] * .8, -.15, G.foot[2] * .9 - .2]; if (dead) t = mix(t, add([0, this.y, 0], rot(bq, [x * .35, .1, (1.5 - n) * .35])), dead); // curled up
      const atk = (m === 'stab' && n === 0 && f === 'l') || (m === 'stab2' && n === 0 && f === 'r') || (m === 'bite' && n === 0) || (m === 'web' && n === 0); if (atk && ph >= 0 && ph < 3) { const lift = m === 'bite' || m === 'web' ? [x * .9, 1.9, 1.5] : [x * .5, 2.3, 1.3], strike = m === 'bite' || m === 'web' ? [x * 1.1, .1, 1.9] : [x * .05, .25, 3.0]; t = ph < 1 ? mix(t, lift, sm(ph * 1.3)) : ph < 2 ? mix(lift, strike, sm((ph - 1) * 2)) : mix(strike, t, sm(ph - 2)); if (f === (m === 'stab' ? 'l' : 'r')) this.tip = toW(t); }
      const a = `leg${n}`; sk.set(i[`${a}a_${f}`], bq); const A = sk.p[i[`${a}a_${f}`]], out = unit([t[0] - A[0], 0, t[2] - A[2]]), ang = atk && ph >= 0 && ph < 3 ? unit(sub(t, A)) : unit([out[0] * .22, -1, out[2] * .22]), C = mad(t, ang, -len(G.shin) * 1); G.l.reach(C, dead ? rot(bq, [x, 1.2, 0]) : [out[0] * .3, 1, out[2] * .3]); sk.p[i[`${a}c_${f}`]] = add(sk.p[i[`${a}b_${f}`]], sub(sk.p[i[`${a}c_${f}`]], sk.p[i[`${a}b_${f}`]])); const c = sk.p[i[`${a}c_${f}`]], real = sub(t, c); const j = i[`${a}c_${f}`]; sk.q[j] = R.swing(unit(G.shin), unit(real)); sk.set(i[`${a}t_${f}`], sk.q[j]);
    }
    sk.write(); this.looks(s, dt); this.mouth = toW(sk.at(i.head, [0, .85, .9])); this.base = this.tip;
  }
}

/** The skeleton of a hundred dead: a fighter five times our size, sunk in the earth to its hips. */
export class Giant {
  static async make(name, _w, { lo = false } = {}) { const g = new Giant(); g.f = await Fighter.make(name, 'none', { lo }); return g; }
  get root() { return this.f.root; } get mats() { return this.f.mats; } get tip() { return this.f.tip; } get base() { return this.f.base; } set scale(v) { this.f.scale = v; } get scale() { return this.f.scale; }
  flash(...a) { this.f.flash(...a); } dispose() { this.f.dispose(); }
  update(s, dt) {
    const S = this.f.scale, t = this.t = (this.t || 0) + dt, e = s.e || {}, side = e.side > 0 ? 'l' : 'r', rise = s.rise ?? 1, F = [Math.sin(s.face), Math.cos(s.face)], W = (x, y, z) => [s.x + F[1] * x + F[0] * z, y, s.z - F[0] * x + F[1] * z], sw = Math.sin(t * .9) * .25; let L = W(2.3, .3 + Math.max(0, sw), 2.5 + sw), Rr = W(-2.3, .3 + Math.max(0, -sw), 2.5 - sw), ln = .62, tw = Math.sin(t * .7) * .1, off = 0, up = 1;
    const st = s.state, k = s.stT; if (st === 'slamUp') { const a = sm(k / .55), H = W(side === 'l' ? 1.6 : -1.6, 7.4, .6); ln = .62 - .75 * a; tw = (side === 'l' ? 1 : -1) * .4 * a; if (side === 'l') L = mix(L, H, a); else Rr = mix(Rr, H, a); } else if (st === 'slam') { const H = [e.tx, .35, e.tz]; ln = 1.12; if (side === 'l') L = H; else Rr = H; off = Math.max(0, Math.hypot(e.tx - s.x, e.tz - s.z) - 4.2); } else if (st === 'sweepUp') { const a = sm(k / .6), x = side === 'l' ? 1 : -1; tw = x * 1.0 * a; ln = .7; const H = W(x * 4.6, 1.2, -.4); if (x > 0) L = mix(L, H, a); else Rr = mix(Rr, H, a); } else if (st === 'sweep' && e.handX !== undefined) { ln = .95; tw = (side === 'l' ? 1 : -1) * (.9 - 1.8 * sm(k / .45)); const H = [e.handX, .7, e.handZ]; if (side === 'l') L = H; else Rr = H; } else if (st === 'rattle') { ln = .15; L = W(3.2, 5.6 + Math.sin(k * 40) * .1, 1.2); Rr = W(-3.2, 5.6 - Math.sin(k * 40) * .1, 1.2); } else if (st === 'broken') { ln = 1.25; up = .7; L = W(2.6, .3, 3.2); Rr = W(-2.6, .3, 3.2); } else if (st === 'dead') { ln = 1.35; up = 1 - sm(k / 2) * 1.2; }
    this.ln = (this.ln ?? ln) + (ln - (this.ln ?? ln)) * Math.min(1, dt * (st === 'slam' ? 16 : 5)); this.tw = (this.tw ?? tw) + (tw - (this.tw ?? tw)) * Math.min(1, dt * 7); this.off = (this.off || 0) + (off - (this.off || 0)) * Math.min(1, dt * 14); this.up = (this.up ?? up) + (up - (this.up ?? up)) * Math.min(1, dt * 4); this.L = this.L ? mix(this.L, L, Math.min(1, dt * (st === 'slam' ? 22 : 8))) : L; this.R = this.R ? mix(this.R, Rr, Math.min(1, dt * (st === 'slam' ? 22 : 8))) : Rr;
    this.f.update({ ...s, x: s.x + F[0] * this.off, z: s.z + F[1] * this.off, y: (-4.1 + (this.up - 1) * 3.4) * (S / 5.2) - (1 - rise) * 7.5, state: 'free', vx: 0, vz: 0, handW: { l: this.L, r: this.R }, lean: this.ln, look: s.look, jaw: (s.jaw || .15) * 1.6 + (st === 'rattle' ? Math.abs(Math.sin(k * 22)) : 0), stance: 'rest', hurtK: 1.4 }, dt); this.mouth = this.f.sk && add([this.root.position.x, this.root.position.y, this.root.position.z], mul(rot(axis(0, 1, 0, s.face), this.f.sk.p[this.f.sk.i.head]), S)); this.skull = this.mouth;
  }
}
export const VIEWS = { dragon: Dragon, orochi: Serpent, spider: Spider };
void dot;
