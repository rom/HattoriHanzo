// Development viewer: ?who=hanzo&cam=x,y,z&at=x,y,z&fov=30&a=turn
import * as T from '../web/vendor/three.js';
import { loadModel, buildGeometry, setModelBase } from '../web/js/gfx/model.js';
import { loadSurfaces, setTexBase, clothMaterial, skinMaterial, eyeMaterial } from '../web/js/gfx/surfaces.js';
import { CAST, PALETTES } from '../web/js/gfx/cast.js';
setModelBase('../web/models/'); setTexBase('../web/tex/');
const q = new URLSearchParams(location.search), nums = (k, d) => (q.get(k) || d).split(',').map(Number);
const r = new T.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
const s = new T.Scene(), cam = new T.PerspectiveCamera(+(q.get('fov') || 30), innerWidth / innerHeight, 0.05, 100); cam.position.set(...nums('cam', '0,1.2,4.2')); cam.lookAt(...nums('at', '0,0.95,0'));
const sky = q.get('sky') || 'day', b = await (await fetch(`../web/sky/${sky}.bin`)).arrayBuffer(); const env = new T.DataTexture(new Uint16Array(b), 256, 128, T.RGBAFormat, T.HalfFloatType); env.mapping = T.EquirectangularReflectionMapping; env.needsUpdate = true; env.flipY = false; env.minFilter = env.magFilter = T.LinearFilter;
const pm = new T.PMREMGenerator(r); s.environment = pm.fromEquirectangular(env).texture; s.environmentIntensity = +(q.get('env') || 0.9); s.background = new T.Color(q.get('bg') || '#5a5d66');
const sun = new T.DirectionalLight('#fff0dc', 3); sun.position.set(2.4, 4, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.6, bottom: -1 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01; s.add(sun); const back = new T.DirectionalLight('#9ec4ff', 1.6); back.position.set(-3, 3, -4); s.add(back);
const fl = new T.Mesh(new T.CircleGeometry(4, 48), new T.MeshStandardMaterial({ color: '#777', roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; s.add(fl);
await loadSurfaces();
const names = (q.get('who') || 'hanzo').split(','), lo = q.get('lo') ? '.lo' : '';
for (const [i, n] of names.entries()) {
  const g = new T.Group(); let list, pal, c = CAST[n];
  if (c) { pal = typeof c.palette === 'string' ? PALETTES[c.palette] : c.palette; const files = c.creature ? [c.creature, ...(c.items || [])] : [c.hair === false ? `head_${c.head}_bald` : `head_${c.head}`, ...c.items]; list = await Promise.all(files.map((f) => loadModel(f + lo))); } else { pal = PALETTES[q.get('pal') || 'hanzo']; list = await Promise.all(n.split('+').map((f) => loadModel(f + lo))); c = { skin: q.get('skin') || 'skin_hanzo' }; }
  const by = {}; for (const f of list) for (const m of f.meshes) (by[m.name] ||= []).push({ m });
  for (const [k, l] of Object.entries(by)) { const mesh = new T.Mesh(buildGeometry(l, { skinned: false }), k === 'skin' ? skinMaterial(c.skin) : k === 'eye' ? eyeMaterial(c.eye) : clothMaterial(pal)); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); }
  g.position.x = (i - (names.length - 1) / 2) * +(q.get('gap') || 1.5); g.rotation.y = +(q.get('a') || 0); g.scale.setScalar(+(q.get('scale') || 1)); s.add(g);
}
await new Promise((k) => setTimeout(k, 600)); r.render(s, cam); await new Promise((k) => setTimeout(k, 100)); r.render(s, cam); document.title = 'ready'; window.tris = r.info.render.triangles;
