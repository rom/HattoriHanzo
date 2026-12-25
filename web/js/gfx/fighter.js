// A living figure with two arms and two legs: puts the baked parts together
// and moves them. Feet plant and step by themselves, hands follow the weapon,
// the weapon follows the move book, and cloth and armour swing after.
import * as T from '../../vendor/three.js';
import { loadModel, buildGeometry } from './model.js';
import { clothMaterial, skinMaterial, eyeMaterial, paletteArray } from './surfaces.js';
import { CAST, PALETTES } from './cast.js';
import { STANCE, WEAPONS } from '../core/moves.js';
import * as R from './rig.js';
const { add, sub, mul, mad, dot, len, cross, unit, mix, qmul, qinv, rot, slerp, axis, frame, euler } = R;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (t) => t * t * (3 - 2 * t), wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const FINGERS = ['index', 'middle', 'ring', 'pinky'], MORPHS = ['blink', 'angry', 'shout', 'smile'];

const geoCache = new Map(), matCache = new Map();
const paletteOf = (p) => (typeof p === 'string' ? PALETTES[p] : p);
/** Geometry of one costume, merged and shared by all who wear it. */
export async function costume(name, lo = false) {
  const key = name + (lo ? '.lo' : ''); if (geoCache.has(key)) return geoCache.get(key);
  const job = (async () => {
    const c = CAST[name], suf = lo ? '.lo' : '', head = `head_${c.head}${c.hair === false && c.head !== 'sensei' ? '_bald' : ''}`, files = c.creature ? [c.creature, ...(c.items || [])] : [head, ...c.items]; if (c.feet) files.push('feet');
    const list = await Promise.all(files.map((f) => loadModel(f + suf))), bones = c.creature ? list[0].bones : await R.humanBones(), by = {}; for (const f of list) for (const m of f.meshes) (by[m.name] ||= []).push({ m });
    const morph = !lo && list[0].meshes.some((m) => m.morph); return { bones, geo: Object.fromEntries(Object.entries(by).map(([k, l]) => [k, buildGeometry(l, { morphs: morph && l.some((x) => x.m.morph) ? MORPHS : null })])) };
  })(); geoCache.set(key, job); return job;
}
export function forget(keep = []) { for (const [k, j] of geoCache) if (!keep.includes(k)) { j.then((c) => Object.values(c.geo).forEach((g) => g.dispose())); geoCache.delete(k); } }
const props = new Map();
export async function prop(name, lo) { const key = name + (lo ? '.lo' : ''); if (!props.has(key)) props.set(key, loadModel(`p_${name}${lo ? '.lo' : ''}`).then((m) => buildGeometry(m.meshes.map((x) => ({ m: x })), { skinned: false }))); return props.get(key); }

const IDENT = new T.Matrix4();
export function skinned(geo, mat, sk) { const m = new T.SkinnedMesh(geo, mat); m.bindMode = 'detached'; m.bind(sk, IDENT); m.bindMatrixInverse.identity(); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; return m; }

// hand poses: how far each joint of a finger closes
const FIST = [1.15, 1.45, 0.85], GRIP = [0.95, 1.25, 0.75], OPEN = [0.22, 0.28, 0.18], CLAW = [0.35, 0.75, 0.6];
const REST = { t: 0, R: [-0.02, -0.33, 0.24], L: [0.02, -0.34, 0.25], open: 1, tw: 0, meet: 1 };
const ALL = { ...STANCE, rest: REST };

export class Fighter {
  static async make(name, weapon = 'katana', { lo = false, palette = null, wet = 0 } = {}) {
    const c = CAST[name], w = WEAPONS[weapon] || WEAPONS.none, [cos, pg, sg] = await Promise.all([costume(name, lo), w.model ? prop(w.model, lo) : null, c.saya && w.model === 'katana' || c.saya === 'back' ? prop('saya', lo) : null]); return new Fighter(name, c, w, cos, pg, sg, lo, palette, wet);
  }
  constructor(name, c, w, cos, pg, sg, lo, palette, wet) {
    this.name = name; this.c = c; this.w = w; this.lo = lo; this.root = new T.Group(); this.sk = new R.Skeleton(cos.bones); this.mats = []; const pal = paletteOf(palette || c.palette), sk = this.sk;
    const cloth = clothMaterial(pal); cloth.userData.u.uWet.value = wet; this.cloth = cloth; this.meshes = [];
    for (const [k, g] of Object.entries(cos.geo)) { const m = skinned(g, k === 'skin' ? skinMaterial(c.skin || 'skin_hanzo', { tint: c.skinTint }) : k === 'eye' ? eyeMaterial(c.eye, c.creature && c.creature !== 'tengu' ? 1.4 : 0) : cloth, sk); if (k === 'eye') m.castShadow = false; this.root.add(m); this.meshes.push(m); this.mats.push(m.material); if (g.morphAttributes.position) { m.morphTargetInfluences = MORPHS.map(() => 0); this.faces = (this.faces || []).concat(m); } }
    this.hold = new T.Group(); this.hold.matrixAutoUpdate = false; if (pg) { const m = new T.Mesh(pg, cloth); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.hold.add(m); this.root.add(this.hold); this.blade = m; }
    if (sg) { this.saya = new T.Mesh(sg, cloth); this.saya.castShadow = true; this.saya.matrixAutoUpdate = false; this.saya.frustumCulled = false; this.root.add(this.saya); }
    const P = this.P = sk.rest, i = this.i = sk.i; this.arm = { l: new R.Limb(sk, 'upperarm_l', 'lowerarm_l', 'hand_l'), r: new R.Limb(sk, 'upperarm_r', 'lowerarm_r', 'hand_r') }; this.leg = { l: new R.Limb(sk, 'thigh_l', 'calf_l', 'foot_l'), r: new R.Limb(sk, 'thigh_r', 'calf_r', 'foot_r') };
    this.hipY = P[i.pelvis][1]; this.legLen = Math.min(this.leg.l.max, this.leg.r.max); this.u = P[i.head][1] / 1.52; this.sho = mul(add(P[i.upperarm_l], P[i.upperarm_r]), .5); this.ankle = P[i.foot_l][1];
    // the frame of each hand at rest: a = towards the thumb, f = fingers, n = out of the palm
    this.hand = {}; for (const s of 'lr') { const H = P[i[`hand_${s}`]], a0 = unit(sub(P[i[`index_01_${s}`]], P[i[`pinky_01_${s}`]])), f = unit(sub(P[i[`middle_01_${s}`]], H)), a = unit(sub(a0, mul(f, dot(a0, f)))); let n = cross(f, a); const th = sub(P[i[`thumb_03_${s}`]], H); if (dot(n, th) < 0) n = mul(n, -1); this.hand[s] = { a, f, n, inv: qinv(R.basis(cross(a, f), a, f)), side: dot(cross(a, f), n) > 0 ? 1 : -1, curl: dot(rot(axis(...a, .3), f), n) > 0 ? 1 : -1 }; }
    this.springs = []; const sp = (n, d, o) => { if (i[n] !== undefined) this.springs.push(new R.Spring(sk, n, mul(d, this.u), o)); }; if (!lo) { for (const s of 'lr') { const x = s === 'l' ? 1 : -1; sp(`sode_${s}`, [.085 * x, -.24, 0], { k: 110, c: 10, g: 5, max: .55 }); if (c.items?.some((n) => /kimono|robe/.test(n))) sp(`sleeve_${s}`, [.05 * x, -.22, .05], { k: 45, c: 6, g: 9, max: .8 }); } sp('hair_1', [0, -.05, -.15], { k: 90, c: 9, g: 3, max: .7 }); sp('hair_2', [0, -.24, -.04], { k: 40, c: 5, g: 6, max: .9 }); sp('obi_1', [0, -.18, -.03], { k: 60, c: 7 }); sp('obi_2', [0, -.2, -.02], { k: 45, c: 6 }); if (name === 'tengu') this.wings = true; else { sp('back_1', [0, -.28, -.05], { k: 55, c: 7, g: 7, max: .9 }); sp('back_2', [0, -.32, -.04], { k: 40, c: 6, g: 7, max: 1 }); sp('back_3', [0, -.32, -.03], { k: 34, c: 5, g: 7, max: 1.1 }); } }
    this.kusa = []; for (let k = 0; k < 7; k++) { const a = (2 * Math.PI * k) / 7; this.kusa.push({ sp: new R.Spring(sk, `kusa_${k}`, mul(unit([Math.sin(a) * .32, -1, Math.cos(a) * .32]), .33 * this.u), { k: 120, c: 11, g: 5, max: .8 }), out: [Math.sin(a), 0, Math.cos(a)] }); }
    this.feet = { l: { p: null, t: 1 }, r: { p: null, t: 1 } }; this.pose = null; this.lean = { p: 0, r: 0, vp: 0, vr: 0 }; this.phase = 0; this.breath = Math.random() * 6; this.blink = 1 + Math.random() * 3; this.face = { blink: 0, angry: 0, shout: 0, smile: 0 }; this.mood = {}; this.fall = 0; this.scale = 1; this.tip = [0, 0, 0]; this.base = [0, 0, 0]; this.look = null; this.crouch = 0; this.drawn = 1;
  }
  dispose() { this.sk.dispose(); this.mats.forEach((m) => m.dispose()); this.root.removeFromParent(); }
  flash(r, g, b) { this.fl = [r, g, b, 1]; }
  /** The pose of the current move, or of the stance. */
  want(s) {
    const base = ALL[s.stance || (s.guard ? this.w.guard : this.w.idle)] || ALL.rest; if (!s.keys) return this.norm(base); const k = s.keys, t = s.ph, first = { ...base, t: 0 }, last = { ...base, t: 3, spin: k.some((q) => q.spin) ? 1 : 0 }; let a = first, b = last; for (const q of k) { if (q.t <= t) a = q; else { b = q; break; } } if (a === k.at(-1) && b === k.at(-1)) b = last;
    let f = clamp((t - a.t) / Math.max(.001, b.t - a.t), 0, 1); f = t < 1 ? 1 - (1 - f) * (1 - f) : t < 2 ? f : sm(f); return this.blend(this.norm(a), this.norm(b), f);
  }
  norm(k) { if (k.n) return k.n; const o = { tw: 0, ln: 0, sd: 0, cr: 0, spin: 0, open: 0, foot: null, fw: 0, meet: 0, ...k }; if (k.g) o.q = R.basis(unit(cross(unit(k.b), unit(sub(k.e, mul(unit(k.b), dot(k.e, unit(k.b))))))), unit(k.b), unit(sub(k.e, mul(unit(k.b), dot(k.e, unit(k.b)))))); try { Object.defineProperty(k, 'n', { value: o, enumerable: false }); } catch { /* frozen */ } return o; }
  blend(a, b, t) { const o = {}; for (const k of ['tw', 'ln', 'sd', 'cr', 'open', 'fw', 'meet']) o[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t; o.spin = b.spin ? (a.spin || 0) + (b.spin - (a.spin || 0)) * t : 0; if (a.q && b.q) { o.q = slerp(a.q, b.q, t); o.g = this.arc(a.g, b.g, t); } else { o.q = b.q || a.q; o.g = b.g || a.g; } for (const h of 'RL') o[h] = a[h] && b[h] ? mix(a[h], b[h], t) : a[h] || b[h]; o.foot = b.foot || a.foot; if (a.foot && b.foot) o.foot = mix(a.foot, b.foot, t); return o; }
  /** Hands travel round the body, not through it. */
  arc(a, b, t) { const p = mix(a, b, t), la = Math.hypot(a[0], a[2]), lb = Math.hypot(b[0], b[2]), l = Math.hypot(p[0], p[2]), w = la + (lb - la) * t; if (l > .02 && l < w && w > .15) { const k = Math.min(1.6, 1 + (w / l - 1) * .7); p[0] *= k; p[2] *= k; } return p; }

  /** s: {x, y, z, face, vx, vz, keys, ph, guard, stance, state, stT, fallDir, fallKind, look, hurt}. */
  update(s, dt) {
    const sk = this.sk, i = this.i, P = this.P, u = this.u, S = this.scale, h = Math.min(dt, .05); this.time = (this.time || 0) + dt;
    // --- blend to the wanted pose ---
    const w = this.want(s); if (!this.pose) this.pose = w; else { const fast = s.keys ? (s.ph > 1 && s.ph < 2.1 ? 60 : 22) : 11; if (s.keys !== this.lastKeys) { this.from = this.pose; this.bl = 0; this.lastKeys = s.keys; } if (this.from && this.bl < 1) { this.bl = Math.min(1, this.bl + dt / (s.keys ? .09 : .20)); this.pose = this.blend(this.from, w, sm(this.bl)); } else this.pose = s.keys ? w : this.blend(this.pose, w, 1 - Math.exp(-fast * dt)); }
    const p = this.pose, face = s.face + (p.spin || 0) * Math.PI * 2, sp = Math.hypot(s.vx, s.vz) / S, cf = Math.cos(face), sf = Math.sin(face), fwd = (s.vx * sf + s.vz * cf) / S, side = (s.vx * cf - s.vz * sf) / S;
    const down = s.state === 'dead' || s.state === 'down', lie = s.state === 'dead' ? sm(clamp(s.stT / .75, 0, 1)) : s.state === 'down' ? sm(clamp(s.stT / .35, 0, 1)) * (1 - sm(clamp((s.stT - .9) / .6, 0, 1))) : 0; const kneel = s.state === 'broken' ? sm(clamp(s.stT / .25, 0, 1)) : s.kneel || 0;
    this.breath += dt * (sp > 1 ? 4 : 1.9); const br = Math.sin(this.breath);
    // recoil
    if (s.hurt && !this.wasHurt) { const a = s.hurtDir - face; this.lean.vp -= Math.cos(a) * (s.hurtK || 5); this.lean.vr += Math.sin(a) * (s.hurtK || 5); } this.wasHurt = s.hurt; const L = this.lean; for (const [a, v] of [['p', 'vp'], ['r', 'vr']]) { L[v] += (-L[a] * 130 - L[v] * 13) * h; L[a] = clamp(L[a] + L[v] * h, -.7, .7); }
    // --- the root in the world ---
    const root = this.rootT = { p: [s.x, s.y || 0, s.z], q: axis(0, 1, 0, face), s: S }, toL = (v) => rot(qinv(root.q), mul(sub(v, root.p), 1 / S)), toW = (v) => add(root.p, mul(rot(root.q, v), S)); this.root.position.set(...root.p); this.root.quaternion.set(...root.q); this.root.scale.setScalar(S);
    // --- feet ---
    const air = (s.y || 0) > .15, lead = this.w.lead || 1, st = s.keys || s.guard || this.w.model || this.w.idle === 'fists', wide = s.sit ? .15 : st && !s.calm ? .125 : .10, long = st && !s.calm ? (sp > 2.5 ? .06 : .19) : .03, run = clamp((sp - 2.2) / 2, 0, 1); let lift = 0;
    this.crouch += ((p.cr || 0) + kneel * .42 + (st && !s.calm ? .035 : 0) + run * .03 + (s.crouch || 0) - this.crouch) * (1 - Math.exp(-14 * dt));
    const home = { l: [wide * u, 0, long * lead * u], r: [-wide * u, 0, -long * lead * u] };
    for (const f of 'lr') {
      const F = this.feet[f], o = this.feet[f === 'l' ? 'r' : 'l'], T_ = clamp(.30 - sp * .035, .13, .30), ahead = Math.min(.42, sp * .15), lookA = ahead / Math.max(.5, sp), goal = add(toW(home[f]), [s.vx * lookA, 0, s.vz * lookA]); goal[1] = s.y || 0;
      if (!F.p || len(sub(F.p, goal)) > 1.7 * S || air || lie > .4) { F.p = goal; F.t = 1; F.a = face; }
      const err = Math.hypot(F.p[0] - goal[0], F.p[2] - goal[2]) / S, turned = Math.abs(wrap((F.a ?? face) - face)); if (F.t >= 1 && (err > .13 + ahead * 1.75 || turned > .75) && (o.t >= 1 || (sp > 2.2 && o.t > .55)) ) { F.t = 0; F.s = F.p; F.a0 = F.a ?? face; }
      if (F.t < 1) { F.t = Math.min(1, F.t + dt / T_); const k = sm(F.t); F.w = [F.s[0] + (goal[0] - F.s[0]) * k, goal[1] + Math.sin(F.t * Math.PI) * (.05 + Math.min(.17, sp * .035)) * S, F.s[2] + (goal[2] - F.s[2]) * k]; F.a = F.a0 + wrap(face - F.a0) * k; F.pitch = Math.sin(F.t * Math.PI * 1.0) * (.35 + run * .6) * (1 - F.t) - Math.sin(F.t * Math.PI) * .25 * F.t * Math.sign(fwd || 1); if (F.t >= 1) { F.p = goal; F.landed = true; } } else { F.w = F.p; F.pitch = (F.pitch || 0) * .7; }
      lift = Math.max(lift, F.w[1] - (s.y || 0));
    }
    // --- pelvis and spine ---
    const fl = toL(this.feet.l.w), fr = toL(this.feet.r.w), mid = mul(add(fl, fr), .5); let py = this.hipY - this.crouch * u - .012 * run + lift / S * .10 + br * .003; const tw = p.tw || 0, twH = clamp(tw * .35 + (this.w.lead ? -.12 * lead * (st ? 1 : 0) : 0), -.6, .6), lnF = (p.ln || 0) + clamp(fwd * .045, -.16, .26) + (s.lean || 0), lnS = (p.sd || 0) - clamp(side * .03, -.12, .12);
    let pel = [clamp(mid[0], -.2, .2) * .55, py, P[i.pelvis][2] + clamp(mid[2], -.3, .3) * .5 - (p.ln || 0) * .16 * u]; for (const f of 'lr') { const T_ = f === 'l' ? fl : fr, hip = sub(P[i[`thigh_${f}`]], P[i.pelvis]), dx = pel[0] + hip[0] - T_[0], dz = pel[2] + hip[2] - T_[2], m = this.legLen * .992, y = Math.sqrt(Math.max(.04, m * m - dx * dx - dz * dz)) + this.ankle - hip[1] + T_[1]; if (!air && lie < .2 && !(p.fw > .3 && f !== 'l') && this.feet[f].t >= 1) pel[1] = Math.min(pel[1], Math.max(y + (sp > .8 ? .05 : .01) * u, py - .11 * u)); }
    let qp = euler(twH, lnF * .30 + L.p * .25, lnS * .4 + L.r * .2); let tilt = null;
    if (lie > 0) { // fall: the whole body turns about the hips
      const kind = s.fallKind || 0, a = (s.fallDir || 0) - face, back = kind !== 1, k = lie, ang = (back ? -1 : 1) * 1.5 * k; tilt = qmul(axis(0, 1, 0, back ? a : a + Math.PI), qmul(axis(1, 0, 0, ang), qinv(axis(0, 1, 0, back ? a : a + Math.PI)))); if (kind === 2) tilt = qmul(axis(0, 1, 0, a), qmul(axis(1, 0, .55, -1.5 * k / 1.14), qinv(axis(0, 1, 0, a)))); const l = Math.hypot(...tilt); tilt = tilt.map((v) => v / l); pel = [0, this.hipY * (1 - k) + (.135 + (back ? .02 : 0)) * u * k + Math.sin(Math.min(1, k) * Math.PI) * .04, 0]; qp = qmul(tilt, qp);
    }
    sk.p[0] = [0, 0, 0]; sk.q[0] = [0, 0, 0, 1]; sk.q[i.pelvis] = qp; sk.p[i.pelvis] = pel; const T0 = tilt || [0, 0, 0, 1], soft = 1 - lie * .7;
    const sp1 = (k, y, a, b, c) => sk.set(i[k], qmul(T0, euler(twH + (tw - twH) * y * soft, lnF * a + L.p * b + kneel * .25 * a, lnS * c + L.r * b))); sp1('spine_01', .25, .5, .45, .5); sp1('spine_02', .6, .75, .7, .7); sp1('spine_03', 1, 1 + br * .012, 1, 1);
    if (br) sk.q[i.spine_03] = qmul(sk.q[i.spine_03], axis(1, 0, 0, br * .012));
    // --- head: keeps its eyes on the opponent ---
    const tgt = s.look ? toL(s.look) : [0, this.hipY * 1.7, 3]; sk.set(i.neck, sk.q[i.spine_03]); let hq = sk.q[i.spine_03]; if (lie < .3) { const o = sk.p[i.neck], d = sub(tgt, add(o, [0, .12, 0])), yaw = clamp(Math.atan2(d[0], d[2]), -1.05, 1.05), pit = clamp(-Math.atan2(d[1], Math.hypot(d[0], d[2])), -.55, .7); this.hy = (this.hy ?? yaw) + (yaw - (this.hy ?? yaw)) * (1 - Math.exp(-10 * dt)); this.hp = (this.hp ?? pit) + (pit - (this.hp ?? pit)) * (1 - Math.exp(-10 * dt)); hq = euler(this.hy * .92, this.hp * .85 + L.p * .5 + kneel * .5 + (s.nod || 0), L.r * .5 + (s.headTilt || 0)); }
    sk.set(i.neck, slerp(sk.q[i.spine_03], hq, .5)); sk.set(i.head, hq); if (i.jaw !== undefined) sk.set(i.jaw, qmul(hq, axis(1, 0, 0, (s.jaw ?? this.face.shout * .5) * .55)));
    // --- arms ---
    const cq = qmul(T0, axis(0, 1, 0, twH + (tw - twH) * .75)), chest = sk.at(i.spine_03, this.sho), A = (v) => add(chest, rot(cq, mul(v, u))); let hands = {};
    for (const f of 'lr') { const up = p.q ? p.g[1] : (p[f === 'l' ? 'L' : 'R'] || [0, -.4])[1]; sk.set(i[`clavicle_${f}`], qmul(sk.q[i.spine_03], axis(0, 0, 1, (f === 'l' ? 1 : -1) * clamp(up + .2, 0, .5) * .55))); sk.set(i[`upperarm_${f}`], sk.q[i.spine_03]); }
    if (s.state === 'dead' && lie > .15 && this.w.hands) { // the weapon slips out of the hands and lies beside him
      const k = sm(clamp((lie - .15) / .6, 0, 1)), g1 = [-.75 * u, .025 - (s.y || 0) / S, .25 * u], q1 = frame([-.35, .02, .94], [-.94, 0, -.35]); this.d0 ||= { g: this.wg || g1, q: this.wq || q1 }; this.setHold(mix(this.d0.g, g1, k), slerp(this.d0.q, q1, k)); for (const f of 'rl') { const x = f === 'l' ? 1 : -1; this.free(f, add(sk.p[i[`upperarm_${f}`]], rot(T0, mul([x * (.36 + .1 * (s.fallKind || 0)), -.28 + .22 * (s.fallKind === 1 ? 1 : 0), .02], u))), cq, p, 'open'); }
    } else if (p.q && this.w.hands && !s.sheathed) {
      let g = A(p.g); const q = qmul(cq, p.q), b = rot(q, [0, 1, 0]), one = this.w.hands.length === 1 || p.L, off = { r: this.w.hands[0] * u, l: (this.w.hands[1] ?? 0) * u };
      // pull the weapon in until both hands can hold it
      for (let n = 0; n < 2; n++) for (const f of one ? 'r' : 'rl') { const H = mad(g, b, off[f]), o = sk.p[i[`upperarm_${f}`]], d = sub(H, o), l = len(d), m = this.arm[f].max * .965 + .03 * u; if (l > m) g = mad(g, d, -(l - m) / l); }
      this.grip(g, q, b, off, one ? 'r' : 'rl', cq); this.setHold(g, q); this.wq = q; this.wg = g; if (one) this.free('l', A(p.L || ALL.rest.L), cq, p, 'fist');
    } else { for (const f of 'rl') this.free(f, s.handW?.[f] ? toL(s.handW[f]) : A(p[f === 'l' ? 'L' : 'R'] || (s.sheathed ? (f === 'l' ? [.17, -.50, .16] : [-.25, -.62, .06]) : REST[f === 'l' ? 'L' : 'R'])), cq, p, this.w.claws ? 'claw' : p.open > .5 || this.w.idle === 'rest' ? 'open' : 'fist'); if (this.blade) { if (s.sheathed) { const m = this.sheath(cq); this.setHold(m.g, m.q); } } }
    if (this.saya) { const m = this.c.saya === 'back' ? this.backpack(cq) : this.sheath(cq); this.saya.matrix.compose(V(m.g), Q(qmul(m.q, [1, 0, 0, 0])), V([u, u, u])); }
    // --- legs ---
    for (const f of 'lr') {
      const F = this.feet[f], hip = `thigh_${f}`, x = f === 'l' ? 1 : -1; sk.set(i[hip], qp); let t = f === 'l' ? fl : fr, fq, pole;
      if (lie > 0 || air) { const bend = s.state === 'dead' ? (x === (s.fallKind === 2 ? 1 : -1) ? .55 : .12) : .5, loose = add(sk.p[i[hip]], rot(qp, [x * .06 * u, -this.legLen * (1 - bend * .22), (air ? .15 : bend * .35) * u])); const g0 = add(t, [0, this.ankle, 0]); t = air ? loose : mix(g0, loose, sm(clamp(lie * 1.6, 0, 1))); if (!air) t[1] = Math.max(t[1], .05 * u); fq = slerp(axis(0, 1, 0, x * .2), qp, air ? .7 : lie); pole = rot(qp, [x * .25, 0, 1]); } else { t = add(t, [0, this.ankle, 0]); const a = wrap((F.a ?? face) - face) + x * (st ? .22 : .16), pt = clamp(F.pitch || 0, -.5, .9); fq = qmul(axis(0, 1, 0, a), axis(1, 0, 0, pt)); if (pt > 0) t = add(t, [0, Math.sin(pt) * .10 * u, 0]); pole = [x * (.22 + this.crouch * 1.1), 0, 1]; }
      if (p.foot && f === 'r' && (p.fw || 0) > 0 && lie === 0) { const k = add(rot(axis(0, 1, 0, tw * .2), mul(p.foot, u)), [0, 0, 0]); t = mix(t, k, p.fw); fq = slerp(fq, qmul(axis(0, 1, 0, tw * .3), axis(1, 0, 0, -.9)), p.fw); }
      if (kneel > 0 && f === (lead > 0 ? 'r' : 'l')) { t = mix(t, [x * .11 * u, this.ankle + .05 * u, pel[2] - .42 * u], kneel); fq = slerp(fq, axis(1, 0, 0, 1.1), kneel); }
      this.leg[f].reach(t, pole); sk.q[i[`foot_${f}`]] = fq; sk.set(i[`ball_${f}`], F.pitch > .1 && !air && lie === 0 ? slerp(fq, axis(0, 1, 0, F.a ? wrap(F.a - face) : 0), .8) : fq);
    }
    // --- hanging things ---
    if (!this.lo || dt === 0) for (const q of this.springs) { q.wind = s.wind ? [s.wind[0] * (.6 + .4 * Math.sin(this.time * 2.3)), 0, s.wind[2] * (.6 + .4 * Math.sin(this.time * 1.7))] : null; q.step(dt, root); }
    const td = {}; for (const f of 'lr') td[f] = unit(sub(sk.p[i[`calf_${f}`]], sk.p[i[`thigh_${f}`]])); for (const k of this.kusa) { const o = rot(qp, k.out), m = Math.max(0, ...['l', 'r'].map((f) => { const x = f === 'l' ? 1 : -1; return k.out[0] * x < -.35 ? 0 : dot(td[f], o) * (k.out[0] * x < .2 ? .92 : 1.02); })), d = unit(add(rot(qp, k.sp.u), mul(o, Math.min(1.5, m / Math.max(.25, -Math.min(td.l[1], td.r[1])))))); if (this.lo) { sk.set(k.sp.i, qp); sk.q[k.sp.i] = qmul(R.swing(rot(qp, k.sp.u), d), qp); } else k.sp.step(dt, root, d); }
    if (this.lo) for (const n of ['sode_l', 'sode_r', 'hair_1', 'hair_2', 'sleeve_l', 'sleeve_r', 'obi_1', 'obi_2', 'back_1', 'back_2', 'back_3']) if (i[n] !== undefined) sk.set(i[n], sk.q[sk.par[i[n]]]);
    if (this.wings) { const fl_ = s.y > .3 ? Math.sin(this.time * 11) * .7 : .25 + Math.sin(this.time * 1.6) * .08, b = sk.q[i.spine_03]; sk.set(i.back_1, b); for (const [n, x] of [['back_2', 1], ['back_3', -1]]) { sk.q[i[n]] = qmul(b, qmul(axis(0, 1, 0, x * (.15 + (s.keys ? -.25 : 0))), axis(0, 0, 1, x * fl_))); sk.p[i[n]] = sk.at(i.back_1, [x * .05, P[i.back_1][1] - .05, P[i.back_1][2]]); const r = sk.rest[i[n]]; sk.p[i[n]] = add(sk.p[i[n]], rot(sk.q[i[n]], sub(r, [x * .05, P[i.back_1][1] - .05, P[i.back_1][2]]))); } }
    sk.write(); this.looks(s, dt); if (this.w.model && p.q) { const b = rot(root.q, rot(this.wq || [0, 0, 0, 1], [0, 1, 0])), g = toW(this.wg || [0, 1, 0]); this.base = mad(g, b, .12 * S * u); this.d0 = s.state === 'dead' ? this.d0 : null; this.tip = mad(g, b, this.w.len * .78 * S * u + .12); } else { this.tip = toW(sk.p[i[s.move === 'jab' ? 'hand_l' : s.move === 'kick' ? 'foot_r' : 'hand_r']]); this.base = this.tip; }
  }
  setHold(g, q) { const u = this.u; this.hold.matrix.compose(V(g), Q(q), V([u, u, u])); this.hold.matrixWorldNeedsUpdate = true; }
  sheath(cq) { const sk = this.sk, i = this.i, u = this.u, q = sk.q[i.pelvis]; return { g: add(sk.p[i.pelvis], rot(q, [.165 * u, .10 * u, .10 * u])), q: qmul(q, frame([.10, -.36, -.93], [.2, .9, -.3])) }; }
  backpack() { const sk = this.sk, i = this.i, u = this.u, q = sk.q[i.spine_03]; return { g: sk.at(i.spine_03, [-.14 * u, 1.50 * u, -.15 * u]), q: qmul(q, frame([.62, -.78, -.02], [0, 0, 1])) }; }
  /** Closes the hands around a shaft at g with direction b. */
  grip(g, q, b, off, list, cq) {
    const sk = this.sk, i = this.i, u = this.u; for (const f of list) {
      const x = f === 'l' ? 1 : -1, h = this.hand[f], G = mad(g, b, off[f]), sh = sk.p[i[`upperarm_${f}`]], pole0 = rot(cq, [x * (.75 + Math.max(0, G[1] - sh[1]) * 1.2), -.85 + Math.max(0, G[1] - sh[1]) * 1.6, -.25 + Math.max(0, G[1] - sh[1]) * 1.6]);
      // fingers point away from the forearm, square to the shaft
      let el = add(sh, mul(unit(add(mul(unit(sub(G, sh)), .75), mul(unit(pole0), .66))), this.arm[f].u)); let fd = unit(sub(G, el)); fd = sub(fd, mul(b, dot(fd, b))); fd = len(fd) < .2 ? unit(sub(rot(cq, [-x * .5, -.2, .8]), mul(b, dot(rot(cq, [-x * .5, -.2, .8]), b)))) : unit(fd); const n = mul(cross(b, fd), h.side); // out of the palm
      const Hq = qmul(R.basis(cross(b, fd), b, fd), h.inv), palm = rot(Hq, h.n); void n; const W = sub(G, add(mul(fd, .078 * u), mul(palm, .030 * u))); const H = this.arm[f].reach(W, pole0); sk.p[i[`hand_${f}`]] = H; sk.q[i[`hand_${f}`]] = Hq; this.fingers(f, GRIP, .9);
    }
  }
  /** A hand without a weapon at a point. */
  free(f, at, cq, p, kind) {
    const sk = this.sk, i = this.i, x = f === 'l' ? 1 : -1, h = this.hand[f], sh = sk.p[i[`upperarm_${f}`]], up = Math.max(0, at[1] - sh[1] + .25), pole = rot(cq, [x * .75, -.9 + up * .8, -.55]); let t = at; const d = sub(t, sh), m = this.arm[f].max * .97; if (len(d) > m) t = add(sh, mul(unit(d), m)); this.arm[f].reach(t, pole); const el = sk.p[i[`lowerarm_${f}`]], fd = unit(add(unit(sub(t, el)), rot(cq, kind === 'open' && p.open > .5 && !p.meet ? [0, .9, .3] : [0, 0, .25]))); let a = rot(cq, kind === 'fist' || kind === 'claw' ? [0, .72, 0].map((v, k) => v + (k === 0 ? -x * .7 : 0)) : [x * .12, .75, .65]); a = unit(sub(a, mul(fd, dot(a, fd)))); sk.q[i[`hand_${f}`]] = qmul(R.basis(cross(a, fd), a, fd), h.inv); this.fingers(f, kind === 'open' ? OPEN : kind === 'claw' ? CLAW : FIST, kind === 'open' ? .2 : 1);
  }
  fingers(f, c, thumb) {
    const sk = this.sk, i = this.i, h = this.hand[f], H = sk.q[i[`hand_${f}`]]; for (const [n, name] of FINGERS.entries()) { let a = 0; for (let k = 0; k < 3; k++) { a += c[k] * (1 + n * .03); sk.set(i[`${name}_0${k + 1}_${f}`], qmul(H, axis(...h.a, a * h.curl))); } } let a = 0; for (let k = 0; k < 3; k++) { a += [.25, .45, .5][k] * thumb; sk.set(i[`thumb_0${k + 1}_${f}`], qmul(H, axis(...h.f, a * -h.curl * h.side * (h.side > 0 ? 1 : 1)))); }
  }
  looks(s, dt) {
    const f = this.face, m = { angry: s.keys ? .9 : s.guard ? .6 : .25, shout: s.keys && s.ph > .8 && s.ph < 2.2 ? .9 : s.state === 'stun' || s.state === 'broken' ? .55 : 0, smile: 0, ...s.mood }; this.blink -= dt; if (this.blink < 0) this.blink = 1.5 + Math.random() * 4; f.blink = s.state === 'dead' && s.stT > .4 ? 1 : this.blink < .14 ? 1 - Math.abs(this.blink / .07 - 1) : m.blink || 0; for (const k of ['angry', 'shout', 'smile']) f[k] += ((s.state === 'dead' ? (k === 'shout' ? .3 : 0) : m[k]) - f[k]) * (1 - Math.exp(-14 * dt)); if (this.faces) for (const q of this.faces) MORPHS.forEach((k, n) => { q.morphTargetInfluences[n] = f[k]; });
    if (this.fl) { this.fl[3] -= dt * 7; const k = Math.max(0, this.fl[3]); for (const q of this.mats) q.userData.u?.uFlash.value.setRGB(this.fl[0] * k, this.fl[1] * k, this.fl[2] * k); if (k <= 0) this.fl = null; } if (s.fade !== undefined) for (const q of this.mats) if (q.userData.u?.uFade) q.userData.u.uFade.value = s.fade;
  }
}
const _v = [new T.Vector3(), new T.Vector3()]; let vi = 0; const V = (a) => _v[(vi = (vi + 1) % 2)].set(...a), _q = new T.Quaternion(), Q = (a) => _q.set(...a);
export { paletteArray };
