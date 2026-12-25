"""The anatomical base: MakeHuman's CC0 base mesh (hm08) with morph targets,
a skeleton with identity rest rotations, skin weights, and measuring tools
that let clothes and armour be fitted to any body."""
import gzip, json, os
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d

DATA = os.environ.get('MPFB_DATA', 'assets-src/anny/data')  # see docs/DESIGN.md, 'Characters'
_cache = {}

def _load():
    if _cache: return _cache
    V, T, F, G = [], [], [], []
    g = ''
    for line in open(f'{DATA}/mpfb2/3dobjs/base.obj'):
        p = line.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f':
            q = [tuple(int(a) - 1 for a in c.split('/')[:2]) for c in p[1:]]
            F.append(q); G.append(g)
    _cache.update(V=np.array(V), T=np.array(T), F=F, G=np.array(G))
    w = json.load(open(f'{DATA}/mpfb2/rigs/standard/weights.game_engine.json'))['weights']
    rig = json.load(open(f'{DATA}/mpfb2/rigs/standard/rig.game_engine.json'))
    _cache.update(w=w, rig=rig.get('bones', rig))
    _cache['groups'] = {}
    for q, g in zip(F, G): _cache['groups'].setdefault(g, set()).update(a for a, _ in q)
    return _cache

def target(name, n=19158):
    for p in (f'{DATA}/mpfb2/targets/{name}.target.gz', f'{DATA}/faceunits01/targets/faceunits/{name}.target'):
        if os.path.exists(p):
            d = np.zeros((n, 3))
            op = gzip.open if p.endswith('.gz') else open
            for line in op(p, 'rt'):
                q = line.split()
                if len(q) == 4 and q[0][0] != '#': d[int(q[0])] = [float(x) for x in q[1:]]
            return d
    raise FileNotFoundError(name)

# our bones: name, parent. The extra ones carry hanging armour, hair and cloth.
CORE = [('root', None), ('pelvis', 'root'), ('spine_01', 'pelvis'), ('spine_02', 'spine_01'), ('spine_03', 'spine_02'), ('neck', 'spine_03'), ('head', 'neck')]
for s in 'lr':
    CORE += [(f'clavicle_{s}', 'spine_03'), (f'upperarm_{s}', f'clavicle_{s}'), (f'lowerarm_{s}', f'upperarm_{s}'), (f'hand_{s}', f'lowerarm_{s}')]
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        CORE += [(f'{f}_01_{s}', f'hand_{s}'), (f'{f}_02_{s}', f'{f}_01_{s}'), (f'{f}_03_{s}', f'{f}_02_{s}')]
    CORE += [(f'thigh_{s}', 'pelvis'), (f'calf_{s}', f'thigh_{s}'), (f'foot_{s}', f'calf_{s}'), (f'ball_{s}', f'foot_{s}')]
EXTRA = [('sode_l', 'clavicle_l'), ('sode_r', 'clavicle_r')] + [(f'kusa_{i}', 'pelvis') for i in range(7)] + [
    ('hair_1', 'head'), ('hair_2', 'hair_1'), ('sleeve_l', 'lowerarm_l'), ('sleeve_r', 'lowerarm_r'), ('obi_1', 'pelvis'), ('obi_2', 'obi_1'), ('back_1', 'spine_03'), ('back_2', 'back_1'), ('back_3', 'back_2'), ('jaw', 'head')]
MH = {'root': 'Root', 'neck': 'neck_01'}

class Body:
    """mix: {target: weight}; sculpt: optional function(V, joints) -> V."""
    def __init__(self, mix, scale=1.0, sculpt=None, height=None, pre=None):
        c = _load(); self.c = c
        V = c['V'].copy()
        for t, w in mix.items(): V += target(t) * w
        ground = V[list(c['groups']['joint-ground'])].mean(0)[1] if 'joint-ground' in c['groups'] else 0
        self.body_ids = np.array(sorted(c['groups']['body']))
        lo = V[self.body_ids][:, 1].min(); hi = V[self.body_ids][:, 1].max()
        k = (height / (hi - lo)) if height else 0.1 * scale
        V[:, 1] -= lo; V *= k
        if pre is not None: V = pre(V)  # reshapes flesh and joints alike
        self.k = k; self.V = V
        self.J = {n: V[list(ids)].mean(0) for n, ids in c['groups'].items() if n.startswith('joint-')}
        self.bones = [b for b, _ in CORE + EXTRA]; self.parent = dict(CORE + EXTRA)
        self.idx = {b: i for i, b in enumerate(self.bones)}
        P = {}
        for b, _ in CORE:
            h = c['rig'][MH.get(b, b)]['head']
            P[b] = self._joint(h)
        P['root'] = np.zeros(3)
        self.P = P
        self._extras()
        if sculpt is not None: self.V = sculpt(self.V, self)
        # weights of the base mesh on our bones
        n = len(V); W = np.zeros((n, len(self.bones)), np.float32)
        inv = {MH.get(b, b): b for b, _ in CORE}
        for mb, lst in c['w'].items():
            if mb not in inv: continue
            for i, w in lst: W[i, self.idx[inv[mb]]] = w
        W[:, 0] = 0
        s = W.sum(1); W[s < 1e-6, self.idx['pelvis']] = 1; W /= W.sum(1, keepdims=True)
        self.W = W
        self.tree = cKDTree(self.V[self.body_ids])
        self.N = self._normals()

    def _joint(self, h):
        if h.get('strategy') == 'CUBE': return self.J[h['cube_name']].copy()
        if h.get('strategy') == 'MEAN': return self.V[h['vertex_indices']].mean(0)
        if h.get('strategy') == 'VERTEX': return self.V[h['vertex_index']].copy()
        raise ValueError(h)

    def _extras(self):
        P = self.P; H = self.height = self.V[self.body_ids][:, 1].max(); u = H / 1.72; self.u = u
        for s, sx in (('l', 1), ('r', -1)):
            P[f'sode_{s}'] = P[f'upperarm_{s}'] + np.array([0.01 * sx, 0.075, 0]) * u
            P[f'sleeve_{s}'] = P[f'lowerarm_{s}'] * 0.35 + P[f'hand_{s}'] * 0.65
        for i in range(7):
            a = 2 * np.pi * i / 7
            P[f'kusa_{i}'] = np.array([np.sin(a) * 0.155, 0, np.cos(a) * 0.125]) * u + np.array([0, P['spine_01'][1] + 0.0 * u, P['pelvis'][2]])
        h = P['head']; top = np.array([0, H, h[2]])
        P['hair_1'] = np.array([0, H - 0.045 * u, h[2] - 0.075 * u]); P['hair_2'] = P['hair_1'] + np.array([0, -0.09, -0.05]) * u
        P['obi_1'] = np.array([0, P['spine_01'][1] + 0.03 * u, -0.13 * u]); P['obi_2'] = P['obi_1'] + np.array([0, -0.18, -0.03]) * u
        P['jaw'] = (self.J['joint-l-eye'] + self.J['joint-r-eye']) / 2 + np.array([0, -.045, -.075]) * u; P['back_1'] = P['neck'] + np.array([0, -0.02, -0.09]) * u; P['back_2'] = P['back_1'] + np.array([0, -0.28, -0.05]) * u; P['back_3'] = P['back_2'] + np.array([0, -0.32, -0.04]) * u

    def _normals(self):
        N = np.zeros_like(self.V)
        for q in self.c['F']:
            ids = [a for a, _ in q]; p = self.V[ids]
            n = np.cross(p[1] - p[0], p[2] - p[0])
            if len(ids) == 4: n = n + np.cross(p[2] - p[0], p[3] - p[0])
            N[ids] += n
        return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

    def bone_dir(self, a, b): d = self.P[b] - self.P[a]; return d / np.linalg.norm(d)

    def weights(self, p, k=12, sigma=0.03, only=None, drop=None):
        """Skin weights for points, from the nearest skin, smoothed."""
        ids = self.body_ids
        W = self.W[ids]
        if only is not None or drop is not None:
            m = np.zeros(len(self.bones), bool)
            for i, b in enumerate(self.bones): m[i] = (only is None or b in only) and (drop is None or b not in drop)
            W = W * m
            keep = W.sum(1) > 0.3; tree = cKDTree(self.V[ids][keep]); W = W[keep]
        else: tree = self.tree
        d, i = tree.query(p, k=k)
        w = np.exp(-((d - d[:, :1]) / (sigma * self.u)) ** 2)[..., None]
        out = (W[i] * w).sum(1)
        return out / out.sum(1, keepdims=True)

    def torso_points(self):
        if hasattr(self, '_tp'): return self._tp
        ids = self.body_ids; W = self.W[ids]
        limb = [i for i, n in enumerate(self.bones) if n[:-2] in ('upperarm', 'lowerarm', 'hand', 'thumb_01', 'thumb_02', 'thumb_03') or n[:5] in ('index', 'middl', 'ring_', 'pinky')]
        self._tp = self.V[ids][(W[:, limb].sum(1) < 0.45) & (W[:, self.idx['head']] < 0.4)]
        return self._tp

    def ring(self, y, n=96, cz=None, band=0.03, smooth=2.0, hull=True, pts=None):
        """Radius of the body around a vertical axis at height y: (centre z, r[n]).
        Angle 0 points forward (+z), pi/2 to the left hand side (+x)."""
        P = self.torso_points() if pts is None else pts
        band *= self.u
        s = P[np.abs(P[:, 1] - y) < band]
        if cz is None: cz = (s[:, 2].max() + s[:, 2].min()) / 2
        th = np.linspace(0, 2 * np.pi, n, endpoint=False)
        a = np.arctan2(s[:, 0], s[:, 2] - cz); r = np.hypot(s[:, 0], s[:, 2] - cz)
        d = np.stack([np.sin(th), np.cos(th)], 1)
        if hull:  # radius of the convex hull: cloth and plates bridge hollows
            q = np.stack([s[:, 0], s[:, 2] - cz], 1); sup = (q @ d.T).max(0)
            R = np.array([(sup / np.maximum(np.cos(th - t), 1e-3))[np.cos(th - t) > 0.05].min() for t in th])
        else:
            R = np.array([(r * np.exp(-(np.angle(np.exp(1j * (a - t))) / 0.12) ** 2)).max() for t in th])
        return cz, gaussian_filter1d(R, smooth, mode='wrap')

HUMAN = {'macrodetails/asian-male-young': 1.0, 'macrodetails/universal-male-young-averagemuscle-averageweight': 0.45, 'macrodetails/universal-male-young-maxmuscle-averageweight': 0.55}
