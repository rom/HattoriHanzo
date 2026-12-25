// The materials of characters and weapons. One shader draws silk, lacing,
// lacquer, steel, straw, scales and hair: each vertex names a layer of the
// surface atlas and two colours of the wearer's palette, so a complete
// samurai is a single draw call and every clan can have its own colours.
import * as T from '../../vendor/three.js';

export const SLOT = { lacquer: 0, lace: 1, lace2: 2, gold: 3, steel: 4, cloth: 5, cloth2: 6, pattern: 7, cord: 8, straw: 9, hair: 10, skin: 11, skin2: 12, horn: 13, glow: 14, crest: 15 };
const LAYERS = 20, COLS = 4;
let atlasN = null, atlasC = null, texBase = 'tex/';
export const setTexBase = (b) => { texBase = b; };

export const loadImage = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(url)); i.src = url; });

/** Cuts an atlas image into the layers of an array texture. */
async function atlas(name, size, aniso) {
  const img = await loadImage(`${texBase}${name}.webp`), s0 = img.width / COLS, c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(size * size * 4 * LAYERS);
  for (let i = 0; i < LAYERS; i++) { g.drawImage(img, (i % COLS) * s0, Math.floor(i / COLS) * s0, s0, s0, 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); }
  const t = new T.DataArrayTexture(data, size, size, LAYERS); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
export async function loadSurfaces(size = 512, aniso = 8) { if (!atlasN) [atlasN, atlasC] = await Promise.all([atlas('surfN', size, aniso), atlas('surfC', size, aniso)]); }

const tex = new Map();
/** A repeating image texture, cached. */
export function texture(name, { srgb = true, repeat = true, flipY = false, aniso = 8 } = {}) {
  const key = name + srgb + flipY;
  if (!tex.has(key)) { const t = new T.TextureLoader().load(`${texBase}${name}.webp`); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.flipY = flipY; t.anisotropy = aniso; tex.set(key, t); }
  return tex.get(key);
}
export const forgetTextures = (names) => { for (const [k, t] of tex) if (names.some((n) => k.startsWith(n))) { t.dispose(); tex.delete(k); } };

// a normal from two packed channels, without tangents
export const PERTURB = /* glsl */`
vec3 bumpBy(vec3 N, vec3 P, vec2 uv, vec2 m, float k, float side) {
  vec3 a = dFdx(P), b = dFdy(P); vec2 c = dFdx(uv), d = dFdy(uv);
  vec3 q = cross(b, N), r = cross(N, a);
  vec3 t = q * c.x + r * d.x, s = q * c.y + r * d.y;
  float l = max(dot(t, t), dot(s, s)); if (l < 1e-20) return N;
  l = inversesqrt(l); m = (m * 2.0 - 1.0) * k;
  return normalize(t * (m.x * l) * side + s * (m.y * l) * side + N * sqrt(max(0.05, 1.0 - dot(m, m))));
}`;

const srgb = (c) => new T.Color(c);
export const paletteArray = (p) => { const a = []; for (let i = 0; i < 16; i++) a.push(new T.Vector3(1, 1, 1)); for (const [k, v] of Object.entries(p)) { const c = srgb(v); a[SLOT[k]].set(c.r, c.g, c.b); } return a; };

/** The shader for everything baked with layers and palette slots. */
export function clothMaterial(palette, { rim = 0.35, wear = 0.5 } = {}) {
  const m = new T.MeshPhysicalMaterial({ roughness: 1, metalness: 1, sheen: 0, side: T.DoubleSide });
  const u = m.userData.u = { uN: { value: atlasN }, uC: { value: atlasC }, uPal: { value: paletteArray(palette) }, uRim: { value: rim }, uWear: { value: wear }, uFlash: { value: new T.Color(0, 0, 0) }, uFade: { value: 0 }, uGlow: { value: 1 }, uWet: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf; flat varying vec3 vS; varying float vAo; varying vec2 vU; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = floor(surf.xyz + 0.5); vAo = surf.w / 255.0; vU = uv; vL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray uN, uC; uniform vec3 uPal[16]; uniform float uRim, uWear, uFade, uGlow, uWet; uniform vec3 uFlash; flat varying vec3 vS; varying float vAo; varying vec2 vU; varying vec3 vL; vec4 sN, sC;
      float hz(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
      float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hz(i), hz(i + vec3(1,0,0)), f.x), mix(hz(i + vec3(0,1,0)), hz(i + vec3(1,1,0)), f.x), f.y), mix(mix(hz(i + vec3(0,0,1)), hz(i + vec3(1,0,1)), f.x), mix(hz(i + vec3(0,1,1)), hz(i + vec3(1,1,1)), f.x), f.y), f.z); }
      ${PERTURB}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFade > 0.0 && vn(vL * 34.0) * 0.7 + vn(vL * 90.0) * 0.3 < uFade) discard;')
      .replace('#include <map_fragment>', `
      sN = texture(uN, vec3(vU, vS.x)); sC = texture(uC, vec3(vU, vS.x));
      int ia = int(vS.y), ib = int(vS.z);
      vec3 ca = uPal[ia], cb = uPal[ib];
      float grime = vn(vL * 9.0) * 0.6 + vn(vL * 27.0) * 0.4;
      diffuseColor.rgb = mix(ca, cb, sC.r) * sC.g * mix(1.0, 0.62 + 0.55 * grime, uWear);
      float metalA = (ia == 3 || ia == 4 || ia == 15) ? 1.0 : 0.0, metalB = (ib == 3 || ib == 4 || ib == 15) ? 1.0 : 0.0;
      diffuseColor.rgb *= mix(0.35, 1.0, vAo);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sN.b + (grime - 0.5) * 0.22 * uWear, 0.06, 1.0); roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.45, uWet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(sC.b * mix(metalA, metalB, sC.r), (vS.x > 7.5 && vS.x < 8.5) || (vS.x > 16.5 && vS.x < 17.5) ? sC.b * max(metalA, metalB) : 0.0);')
      .replace('#include <normal_fragment_maps>', 'normal = bumpBy(normal, -vViewPosition, vU, sN.rg, 1.0, 1.0);')
      .replace('#include <emissivemap_fragment>', `
      float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
      if (ia == 14) totalEmissiveRadiance += diffuseColor.rgb * 3.0 * uGlow;
      totalEmissiveRadiance += uFlash * (0.35 + fr) + uPal[ia] * fr * uRim * 0.10 * vAo;`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo * vAo; reflectedLight.directSpecular *= mix(0.35, 1.0, vAo);');
  };
  m.customProgramCacheKey = () => 'cloth1';
  return m;
}

/** Human (and demon) skin with its own maps and a soft red terminator. */
export function skinMaterial(name, { tint = '#ffffff', soft = 1 } = {}) {
  const m = new T.MeshPhysicalMaterial({ map: texture(name), color: tint, roughness: 1, metalness: 0, specularIntensity: 0.55 });
  const u = m.userData.u = { uNm: { value: texture(name + '.n', { srgb: false }) }, uFlash: { value: new T.Color(0, 0, 0) }, uSoft: { value: soft }, uFade: { value: 0 }, uWet: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf; varying float vAo; varying vec2 vU; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = surf.w / 255.0; vU = uv; vL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uNm; uniform vec3 uFlash; uniform float uSoft, uFade, uWet; varying float vAo; varying vec2 vU; varying vec3 vL; vec4 sN;\nfloat hz(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }\n${PERTURB}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFade > 0.0 && hz(floor(vL * 60.0)) < uFade) discard;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nsN = texture2D(uNm, vU); diffuseColor.rgb *= mix(0.55, 1.0, vAo);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sN.b * mix(1.0, 0.5, uWet), 0.1, 1.0);')
      .replace('#include <normal_fragment_maps>', 'vec3 smoothN = normal; normal = bumpBy(normal, -vViewPosition, vU, sN.rg, 0.9, 1.0);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float nl = dot(smoothN, directionalLights[0].direction); float band = smoothstep(-0.35, 0.05, nl) * smoothstep(0.55, 0.02, nl);
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.30, 0.055, 0.03) * band * uSoft * 0.17 * vAo; }
      #endif`)
      .replace('#include <emissivemap_fragment>', 'float fr = pow(1.0 - clamp(dot(smoothN, normalize(vViewPosition)), 0.0, 1.0), 4.0); totalEmissiveRadiance += uFlash * (0.35 + fr);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo;');
  };
  m.customProgramCacheKey = () => 'skin1';
  return m;
}
export function eyeMaterial(name = 'eye', glow = 0) { const m = new T.MeshPhysicalMaterial({ map: texture(name), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.3 }); if (glow) { m.emissive = new T.Color(1, 1, 1); m.emissiveMap = m.map; m.emissiveIntensity = glow; } return m; }
