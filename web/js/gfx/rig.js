// Bones, inverse kinematics and springs. Every bone rests without rotation,
// so a pose is one world rotation and one position per bone, in the space of
// the figure. No scene graph is involved: the matrices go straight to the GPU.
import * as T from '../../vendor/three.js';
import { loadModel } from './model.js';

// vectors as arrays, quaternions as [x, y, z, w]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]], axis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const rot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
export const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let k0 = 1 - t, k1 = t; if (d < 0.9995) { const o = Math.acos(d), i = 1 / Math.sin(o); k0 = Math.sin((1 - t) * o) * i; k1 = Math.sin(t * o) * i; } k1 *= s; const q = [a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1], l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
/** The rotation whose columns are the given orthonormal axes. */
export const basis = (x, y, z) => { const t = x[0] + y[1] + z[2]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; };
/** y along a, z as close to b as possible. */
export const frame = (a, b) => { const y = unit(a), x = unit(cross(y, b)), z = cross(x, y); return basis(x, y, z); };
/** The shortest rotation from direction a to b. */
export const swing = (a, b) => { const c = cross(a, b), d = dot(a, b); if (d < -0.9999) return axis(0, 0, 1, Math.PI); const q = [c[0], c[1], c[2], 1 + d], l = Math.hypot(...q); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export const euler = (yaw, pitch, roll) => qmul(qmul(axis(0, 1, 0, yaw), axis(1, 0, 0, pitch)), axis(0, 0, 1, roll));

/** A THREE skeleton that is fed with rotations and positions. */
export class Skeleton extends T.Skeleton {
  constructor(bones) { // [[name, parent, [x, y, z]], ...]
    super(bones.map((b) => { const o = new T.Bone(); o.name = b[0]; return o; }), bones.map(() => new T.Matrix4()));
    this.names = bones.map((b) => b[0]); this.i = Object.fromEntries(this.names.map((n, i) => [n, i])); this.rest = bones.map((b) => b[2]); this.par = bones.map((b) => (b[1] ? this.i[b[1]] : -1)); this.q = bones.map(() => [0, 0, 0, 1]); this.p = this.rest.map((r) => [...r]); this.sc = 1;
    this.computeBoneTexture(); this.write();
  }
  update() {}
  write() {
    const m = this.boneMatrices; for (let i = 0; i < this.q.length; i++) { const [x, y, z, w] = this.q[i], p = this.p[i], r = this.rest[i], o = i * 16; const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y + z * w), c = 2 * (x * z - y * w), d = 2 * (x * y - z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z + x * w), g = 2 * (x * z + y * w), h = 2 * (y * z - x * w), k = 1 - 2 * (x * x + y * y); m[o] = a; m[o + 1] = b; m[o + 2] = c; m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 8] = g; m[o + 9] = h; m[o + 10] = k; m[o + 12] = p[0] - a * r[0] - d * r[1] - g * r[2]; m[o + 13] = p[1] - b * r[0] - e * r[1] - h * r[2]; m[o + 14] = p[2] - c * r[0] - f * r[1] - k * r[2]; m[o + 15] = 1; }
    this.boneTexture.needsUpdate = true;
  }
  /** Places bone i below its parent with a world rotation. */
  set(i, q) { this.q[i] = q; const j = this.par[i]; if (j >= 0) this.p[i] = add(this.p[j], rot(this.q[j], sub(this.rest[i], this.rest[j]))); }
  at(i, v) { return add(this.p[i], rot(this.q[i], sub(v, this.rest[i]))); }
}

/** Two bones reaching for a point; pole is the side the joint bends to. */
export class Limb {
  constructor(sk, a, b, c) { this.sk = sk; [this.a, this.b, this.c] = [a, b, c].map((n) => sk.i[n]); const A = sk.rest[this.a], B = sk.rest[this.b], C = sk.rest[this.c]; this.u = len(sub(B, A)); this.l = len(sub(C, B)); let n = cross(sub(B, A), sub(C, B)); if (len(n) < 1e-4) n = [1, 0, 0]; this.fu = qinv(frame(sub(B, A), cross(n, sub(B, A)))); this.fl = qinv(frame(sub(C, B), cross(n, sub(C, B)))); this.max = this.u + this.l; }
  reach(target, pole) {
    const sk = this.sk, A = sk.p[this.a]; let d = sub(target, A), L = len(d); const m = this.max * 0.995; if (L > m) { d = mul(d, m / L); L = m; } L = Math.max(L, Math.abs(this.u - this.l) + .01); const e = unit(d); let s = sub(pole, mul(e, dot(pole, e))); s = len(s) > 1e-4 ? unit(s) : [0, 0, 1];
    const c = (this.u * this.u + L * L - this.l * this.l) / (2 * this.u * L), h = Math.sqrt(Math.max(0, 1 - c * c)), E = add(A, add(mul(e, c * this.u), mul(s, h * this.u))), H = add(A, mul(e, L)), up = sub(E, A), lo = sub(H, E); let n = cross(up, lo); if (len(n) < 1e-5) n = cross(e, s);
    sk.q[this.a] = qmul(frame(up, cross(n, up)), this.fu); sk.p[this.b] = E; sk.q[this.b] = qmul(frame(lo, cross(n, lo)), this.fl); sk.p[this.c] = H; return H;
  }
}

/** A hanging bone: its tip lags behind, falls and swings. */
export class Spring {
  constructor(sk, name, dir, o = {}) { this.sk = sk; this.i = sk.i[name]; this.j = sk.par[this.i]; this.d = dir; this.L = len(dir); this.u = unit(dir); Object.assign(this, { k: 60, c: 7, g: 6, max: 1.2, ...o }); this.t = null; this.v = [0, 0, 0]; }
  /** root: {p, q, s} of the figure in the world; push: optional least direction (figure space). */
  step(dt, root, push) {
    const sk = this.sk, i = this.i; sk.set(i, sk.q[this.j]); const w = (v) => add(root.p, mul(rot(root.q, v), root.s)), o = w(sk.p[i]); let rd = rot(sk.q[this.j], this.u); if (push) rd = push; const wr = rot(root.q, rd), goal = mad(o, wr, this.L * root.s);
    if (!this.t || len(sub(this.t, goal)) > 2.5 * root.s) { this.t = goal; this.v = [0, 0, 0]; } const n = Math.min(3, Math.max(1, Math.ceil(dt / .012))), h = Math.min(dt, .05) / n;
    for (let q = 0; q < n; q++) { for (let a = 0; a < 3; a++) this.v[a] += ((goal[a] - this.t[a]) * this.k - this.v[a] * this.c - (a === 1 ? this.g : 0)) * h; if (this.wind) { this.v[0] += this.wind[0] * h; this.v[2] += this.wind[2] * h; } this.t = mad(this.t, this.v, h); let r = sub(this.t, o), l = len(r) || 1; r = mul(r, 1 / l); const c = dot(r, wr); if (c < Math.cos(this.max)) { const s = unit(sub(r, mul(wr, c))); r = add(mul(wr, Math.cos(this.max)), mul(s, Math.sin(this.max))); } this.t = mad(o, r, this.L * root.s); }
    const dir = rot(qinv(root.q), unit(sub(this.t, o))), base = rot(sk.q[this.j], this.u); sk.q[i] = qmul(swing(base, dir), sk.q[this.j]);
  }
}
let human = null; export const humanBones = async () => (human ||= (await loadModel('human')).bones);
