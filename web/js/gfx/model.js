// Loads the models that tools/bake writes: a JSON header followed by
// quantised arrays, gzipped. Files are fetched once and shared.
import * as T from '../../vendor/three.js';

const files = new Map();
let base = 'models/';
export const setModelBase = (b) => { base = b; };

export function loadModel(name) {
  if (!files.has(name)) files.set(name, fetch(`${base}${name}.bin`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then(parse).catch((e) => { files.delete(name); throw e; }));
  return files.get(name);
}

function parse(buf) {
  const n = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), o = 8 + n;
  return { bones: head.bones, meta: head.meta, meshes: head.meshes.map((m) => ({
    name: m.name, n: m.n, lo: m.lo, size: m.size,
    pos: new Uint16Array(buf, o + m.pos, m.n * 4), nor: new Int8Array(buf, o + m.nor, m.n * 4), uv: new Float32Array(buf, o + m.uv, m.n * 2), mat: new Uint8Array(buf, o + m.mat, m.n * 4),
    joints: m.joints !== undefined && new Uint8Array(buf, o + m.joints, m.n * 4), weights: m.weights !== undefined && new Uint8Array(buf, o + m.weights, m.n * 4),
    index: m.wide ? new Uint32Array(buf, o + m.index, m.tris * 3) : new Uint16Array(buf, o + m.index, m.tris * 3),
    morph: m.morph && Object.fromEntries(Object.entries(m.morph).map(([k, [at, s]]) => [k, { a: new Int8Array(buf, o + at, m.n * 4), s }])),
  })) };
}

/** Merges baked meshes into one geometry. recolour: per mesh {from: to} palette map. */
export function buildGeometry(list, { morphs = null, skinned = true } = {}) {
  let n = 0, t = 0; for (const { m } of list) { n += m.n; t += m.index.length; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), mat = new Uint8Array(n * 4), idx = n > 65535 ? new Uint32Array(t) : new Uint16Array(t);
  const J = skinned && new Uint8Array(n * 4), W = skinned && new Uint8Array(n * 4), mo = morphs && Object.fromEntries(morphs.map((k) => [k, new Float32Array(n * 3)]));
  let v = 0, i = 0;
  for (const { m, recolour, offset } of list) {
    for (let k = 0; k < m.n; k++) for (let a = 0; a < 3; a++) pos[(v + k) * 3 + a] = m.lo[a] + (m.pos[k * 4 + a] / 65535) * m.size[a] + (offset ? offset[a] : 0);
    nor.set(m.nor, v * 4); uv.set(m.uv, v * 2); mat.set(m.mat, v * 4);
    for (let k = 0; k < m.n; k++) { mat[(v + k) * 4 + 3] = m.pos[k * 4 + 3] >> 8; if (recolour) for (const a of [1, 2]) { const c = recolour[mat[(v + k) * 4 + a]]; if (c !== undefined) mat[(v + k) * 4 + a] = c; } }
    if (skinned) { if (m.joints) { J.set(m.joints, v * 4); W.set(m.weights, v * 4); } else for (let k = 0; k < m.n; k++) W[(v + k) * 4] = 255; }
    if (mo && m.morph) for (const k of morphs) { const s = m.morph[k]; if (s) for (let q = 0; q < m.n; q++) for (let a = 0; a < 3; a++) mo[k][(v + q) * 3 + a] = (s.a[q * 4 + a] / 127) * s.s; }
    for (let k = 0; k < m.index.length; k++) idx[i + k] = m.index[k] + v;
    v += m.n; i += m.index.length;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('surf', new T.BufferAttribute(mat, 4));
  if (skinned) { g.setAttribute('skinIndex', new T.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4, true)); }
  if (mo) { g.morphAttributes.position = morphs.map((k) => { const a = new T.BufferAttribute(mo[k], 3); a.name = k; return a; }); g.morphTargetsRelative = true; }
  g.setIndex(new T.BufferAttribute(idx, 1));
  return g;
}
