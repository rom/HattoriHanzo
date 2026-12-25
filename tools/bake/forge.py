"""Mesh building: parametric surfaces with thickness, laced lames, ribbons,
plates cut from the skin, signed distance fields, and the file format."""
import gzip, json, struct
import numpy as np
from scipy.ndimage import gaussian_filter

# layers of the detail texture (web/js/gfx/surfaces.js uses the same numbers)
L = dict(plain=0, asanoha=1, seigaiha=2, karakusa=3, lacquer=4, lace=5, leather=6, mail=7, steel=8, straw=9, wood=10, wrap=11, scales=12, bone=13, hair=14, hide=15, tiger=16, blade=17, feather=18, hemp=19)
# palette slots
C = dict(lacquer=0, lace=1, lace2=2, gold=3, steel=4, cloth=5, cloth2=6, pattern=7, cord=8, straw=9, hair=10, skin=11, skin2=12, horn=13, glow=14, crest=15)

def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rot(axis, a):
    axis = norm(np.asarray(axis, float)); x, y, z = axis; c, s = np.cos(a), np.sin(a); C1 = 1 - c
    return np.array([[c + x * x * C1, x * y * C1 - z * s, x * z * C1 + y * s], [y * x * C1 + z * s, c + y * y * C1, y * z * C1 - x * s], [z * x * C1 - y * s, z * y * C1 + x * s, c + z * z * C1]])

class Mesh:
    def __init__(self, bones):
        self.bones = bones; self.idx = {b: i for i, b in enumerate(bones)}
        self.parts = []
        self.body = None  # set: surfaces turn their front away from this body
        self.lod = 1.0  # 1 = full detail; smaller = fewer segments
    def seg(self, n, lo=2): return max(lo, int(round(n * self.lod)))

    def outward(self, p, nr, out=None):
        """True when the normals point out: along the vector out, away from the
        middle (out='c'), or like the skin next to them."""
        if isinstance(out, str): d = p - (p.min(0) + p.max(0)) / 2
        elif out is not None: d = np.broadcast_to(np.asarray(out, float), p.shape)
        elif self.body is not None: b = self.body; d = b.N[b.body_ids][b.tree.query(p, k=6)[1]].mean(1)
        else: return None
        return bool(np.einsum('ij,ij->i', nr, d).sum() >= 0)

    def add(self, pos, tri, uv, layer, a, b=None, w=None, nor=None, ao=None, mat='uber', morph=None):
        pos = np.asarray(pos, float); tri = np.asarray(tri, int).reshape(-1, 3)
        n = len(pos)
        if nor is None: nor = vertex_normals(pos, tri)
        if w is None: w = self.bones[0]
        if isinstance(w, str): w = {w: 1.0}
        if isinstance(w, dict):
            W = np.zeros((n, len(self.bones))); 
            for k, v in w.items(): W[:, self.idx[k]] = v
            w = W
        g = lambda v, d: np.full(n, d if v is None else v, float) if np.isscalar(v) or v is None else np.asarray(v, float)
        self.parts.append(dict(pos=pos, tri=tri, uv=np.asarray(uv, float), layer=g(L[layer] if isinstance(layer, str) else layer, 0),
            a=g(C[a] if isinstance(a, str) else a, 0), b=g(C[b] if isinstance(b, str) else (b if b is not None else (C[a] if isinstance(a, str) else a)), 0),
            nor=nor, w=w, ao=g(ao, 1.0), mat=mat, morph=morph))
        return self.parts[-1]

    # --- surfaces -------------------------------------------------------------------
    def surf(self, fn, nu, nv, layer, a, b=None, w=None, closed=False, uv=(1, 1), thick=0.0, flip=False, ao=None, urange=(0, 1), vrange=(0, 1), rim=None, back=None, out=None):
        """fn(u, v) -> (n, 3). w: bone name, dict or function(points) -> weights."""
        nu, nv = self.seg(nu, 3), self.seg(nv, 1)
        u = np.linspace(*urange, nu + 1); v = np.linspace(*vrange, nv + 1)
        uu, vv = np.meshgrid(u, v); uu, vv = uu.ravel(), vv.ravel()
        p = fn(uu, vv)
        q = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
        A, B, D, E = q[:-1, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel()
        tri = np.concatenate([np.stack([A, D, B], 1), np.stack([B, D, E], 1)])
        if flip: tri = tri[:, ::-1]
        nr = vertex_normals(p, tri)
        if self.outward(p, nr, out) is False: flip = not flip; tri = tri[:, ::-1]; nr = -nr
        if closed:
            k = q[:, 0], q[:, -1]; m = norm(nr[k[0]] + nr[k[1]]); nr[k[0]] = m; nr[k[1]] = m
        UV = np.stack([uu * uv[0], vv * uv[1]], 1)
        W = w(p) if callable(w) else w
        ao_ = ao(uu, vv) if callable(ao) else ao
        self.add(p, tri, UV, layer, a, b, W, nr, ao_)
        if thick:
            pi = p - nr * thick
            bk = back or (layer, a, b)
            self.add(pi, tri[:, ::-1], UV, bk[0], bk[1], bk[2], W, -nr, 0.45 if ao is None else np.minimum(ao_, 0.45))
            loops = [q[0], q[-1][::-1]] + ([] if closed else [q[:, -1], q[:, 0][::-1]])
            rl = rim or (layer, a, b)
            for lp in loops:
                e = np.concatenate([p[lp], pi[lp]]); m = len(lp)
                i = np.arange(m - 1); t = np.concatenate([np.stack([i, i + 1, i + m], 1), np.stack([i + 1, i + m + 1, i + m], 1)])
                if flip: t = t[:, ::-1]
                s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[lp], axis=0), axis=1))]) * 20
                WW = {k: v for k, v in W.items()} if isinstance(W, dict) else (W if isinstance(W, str) or W is None else np.concatenate([W[lp], W[lp]]))
                self.add(e, t, np.stack([np.r_[s, s], np.r_[np.zeros(m), np.ones(m)]], 1), rl[0], rl[1], rl[2], WW)
        return p

    def lames(self, fn, n, nu, w, plate='lacquer', lace='lace', cord2=None, width=0.5, lip=0.006, urange=(0, 1), closed=False, over=0.18, laced=True, trim=None, flip=False, rows=3, tile=0.04, out=None):
        """n overlapping rows of plates on the surface fn(u, v) (v runs down),
        tied with vertical silk lacing. width: arc length for the texture."""
        eps = 1e-3
        def off(u, v, d):
            v = np.maximum(v, eps); p = fn(u, v); du = fn(np.clip(u + eps, *([0, 1] if not closed else [-9, 9])), v) - fn(np.clip(u - eps, *([0, 1] if not closed else [-9, 9])), v); dv = fn(u, v + eps) - fn(u, v - eps)
            nr = norm(np.cross(dv, du)) * (-1 if flip else 1); return p + nr * np.asarray(d)[:, None]
        gu, gv = [x.ravel() for x in np.meshgrid(np.linspace(*urange, 17), np.linspace(.05, .95, 5))]; p0 = fn(gu, gv); flip = False
        flip = self.outward(p0, off(gu, gv, np.ones(len(gu))) - p0, out) is False
        for i in range(n):
            v0, v1 = max(0, (i - over) / n), (i + 1) / n
            prof = np.array([[0, 0.0], [0.35, 0.35], [0.8, 0.85], [0.97, 1.0], [1.0, 0.8], [0.985, -0.15]])  # along, out
            if self.lod < 0.5: prof = prof[[0, 3, 5]]
            f = lambda u, t: off(u, v0 + (v1 - v0) * np.interp(t, np.linspace(0, 1, len(prof)), prof[:, 0]), lip * np.interp(t, np.linspace(0, 1, len(prof)), prof[:, 1]) + 0.0008 * i)
            nvv = len(prof) - 1
            keep, self.lod = self.lod, 1.0
            aof = lambda u, t: np.interp(t, [0, 0.25, 0.7, 1], [0.35 if i else 0.8, 0.8, 1, 0.55])
            col = lace if not (cord2 and (i in (n - 1,) if cord2[1] == 'last' else i % 2)) else cord2[0]
            self.surf(f, max(3, int(nu * keep)), nvv, 'lace' if laced else 'lacquer', plate, col if laced else plate, w, closed, (width / tile, 1), ao=aof, urange=urange, out=out)
            self.lod = keep
        if trim and self.lod > 0.4:
            g = lambda u, t: off(u, 1.0 - 0.0 * t, lip + 0.0008 * n) + 0
            us = np.linspace(*urange, self.seg(nu, 4) + 1); self.tube(off(us, np.full_like(us, 0.995), np.full(len(us), lip * 0.9 + 0.0008 * n)), 0.0028, 5, 'steel', trim, w=w, closed=closed)

    def tube(self, pts, r, sides=6, layer='plain', a='cord', b=None, w=None, closed=False, cap=True, uv=30, flat=None, up=None, taper=None):
        """A cord along pts. r: radius or per point; flat: (sx, sy) squash."""
        pts = np.asarray(pts, float); n = len(pts)
        r = np.full(n, r, float) if np.isscalar(r) else np.asarray(r, float)
        sides = max(3, self.seg(sides, 3))
        t = np.gradient(pts, axis=0)
        if closed: t[0] = t[-1] = pts[1] - pts[-2]
        t = norm(t); 
        ref = np.array([0, 1, 0.01]) if up is None else np.asarray(up, float)
        frames = []
        x = np.cross(ref, t[0]); 
        if np.linalg.norm(x) < 1e-3: x = np.cross([1, 0, 0], t[0])
        x = norm(x)
        for i in range(n):
            if up is not None and np.ndim(up) == 2: x = np.cross(up[i], t[i])
            x = norm(x - t[i] * np.dot(x, t[i])); frames.append((x, np.cross(t[i], x)))
        th = np.linspace(0, 2 * np.pi, sides + 1); fx, fy = flat or (1, 1)
        P, N, UV = [], [], []
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        for i, (x, y) in enumerate(frames):
            c = np.cos(th)[:, None] * fx * x + np.sin(th)[:, None] * fy * y
            P.append(pts[i] + c * r[i]); N.append(norm(np.cos(th)[:, None] / fx * x + np.sin(th)[:, None] / fy * y)); UV.append(np.stack([th / (2 * np.pi) * 2, np.full(sides + 1, s[i] * uv)], 1))
        q = np.arange(n * (sides + 1)).reshape(n, sides + 1)
        A, B, D, E = q[:-1, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel()
        tri = np.concatenate([np.stack([A, B, D], 1), np.stack([B, E, D], 1)])
        P = np.concatenate(P); N = np.concatenate(N); UV = np.concatenate(UV)
        W = w(P) if callable(w) else w
        self.add(P, tri, UV, layer, a, b, W, N)
        if cap and not closed:
            for i, sgn in ((0, -1), (n - 1, 1)):
                if r[i] < 1e-4: continue
                ring = q[i, :-1]; cp = np.concatenate([P[ring], pts[i][None]]); m = sides; k = np.arange(m)
                tr = np.stack([k, (k + 1) % m, np.full(m, m)], 1); tr = tr if sgn > 0 else tr[:, ::-1]
                self.add(cp, tr, np.zeros((m + 1, 2)), layer, a, b, (np.concatenate([W[ring], W[ring[:1]]]) if isinstance(W, np.ndarray) else W), np.tile(t[i] * sgn, (m + 1, 1)))

    def ribbon(self, pts, width, side, layer, a, b=None, w=None, thick=0.002, uv=12):
        """A flat band along pts; side: (n, 3) or (3,) direction across it."""
        pts = np.asarray(pts, float); n = len(pts); side = np.broadcast_to(norm(np.asarray(side, float)), (n, 3)); width = np.broadcast_to(np.asarray(width, float), (n,))
        t = np.linspace(0, 1, n)
        f = lambda u, v: np.stack([np.interp(u, t, pts[:, k] ) for k in range(3)], 1) + np.stack([np.interp(u, t, side[:, k] * width) for k in range(3)], 1) * (v - 0.5)[:, None]
        ln = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum()
        keep, self.lod = self.lod, 1.0
        self.surf(f, n - 1, 1, layer, a, b, w, uv=(ln * uv, float(width.mean()) * uv), thick=thick); self.lod = keep

    def skin_patch(self, body, mask, offset, layer, a, b=None, uv=20, thick=0.0, displace=None, subdiv=0, w=None, ao=None, rim=None, groups=('body',), uvfn=None, keep=0.4, smoothing=3, warp=None):
        """A shell over part of the skin: masks, hoods, socks, scalps.
        mask(p, weights, normals) -> bool per point; offset: number or function(p)."""
        tr = body_tris(body, groups); m = mask(body.V, body.W, body.N); sub = subdiv if self.lod > 0.5 else 0
        tr = tr[m[tr].any(1) if sub else m[tr].all(1)]
        if not len(tr): return None
        ids, inv = np.unique(tr, return_inverse=True); tr = inv.reshape(-1, 3)
        p = body.V[ids]; W = body.W[ids]; nr = body.N[ids]
        for _ in range(sub): p, tr, (nr, W) = subdivide(p, tr, [nr, W])
        nr = norm(nr)
        if sub:  # cut the edge on the finer mesh, then smooth it
            tr = tr[mask(p, W, nr)[tr].all(1)]; ids, inv = np.unique(tr, return_inverse=True); tr = inv.reshape(-1, 3); p, W, nr = p[ids], W[ids], nr[ids]
        d = offset(p) if callable(offset) else np.full(len(p), offset)
        q = p + nr * np.asarray(d)[:, None]
        q = relax(q, tr, smoothing)
        if warp is not None: q = relax(warp(q, nr), tr, 2)
        for _ in range(2 if sub else 0): q = relax(q, tr, 4, edge_only=True)
        if displace is not None: n2 = vertex_normals(q, tr); q = q + n2 * displace(p)[:, None]
        n2 = vertex_normals(q, tr); keep = keep if subdiv and self.lod > .5 else 1 if self.lod > .5 else .22
        if keep < 1 and len(tr) > 300:
            import fast_simplification
            from scipy.spatial import cKDTree
            q2, t2 = fast_simplification.simplify(q.astype(np.float32), tr.astype(np.int32), 1 - keep); _, j = cKDTree(q).query(q2)
            q, tr, p, W, n2 = np.asarray(q2, float), t2, p[j], W[j], n2[j]
        UV = uvfn(p) if uvfn else np.stack([np.arctan2(p[:, 0], p[:, 2]) * 0.1 * uv, p[:, 1] * uv], 1)
        if w is not None: W = w(q) if callable(w) else w
        self.add(q, tr, UV, layer, a, b, W, n2, ao(p) if callable(ao) else ao)
        if thick:
            qi = q - n2 * thick
            self.add(qi, tr[:, ::-1], UV, layer, a, b, W, -n2, 0.4)
            e = np.concatenate([tr[:, [0, 1]], tr[:, [1, 2]], tr[:, [2, 0]]]); key = np.sort(e, 1); _, first, cnt = np.unique(key, axis=0, return_index=True, return_counts=True)
            be = e[first[cnt == 1]]; rl = rim or (layer, a, b)
            P = np.concatenate([q[be[:, 0]], q[be[:, 1]], qi[be[:, 0]], qi[be[:, 1]]]); m = len(be); i = np.arange(m)
            WW = np.concatenate([W[be[:, 0]], W[be[:, 1]], W[be[:, 0]], W[be[:, 1]]]) if isinstance(W, np.ndarray) else W
            self.add(P, np.concatenate([np.stack([i, i + 2 * m, i + m], 1), np.stack([i + m, i + 2 * m, i + 3 * m], 1)]), np.zeros((4 * m, 2)), rl[0], rl[1], rl[2], WW)
        return q, tr

    def sdf(self, f, lo, hi, cell, layer, a, b=None, w=None, uv=10, keep=1.0, ao=None, color=None):
        """Marching cubes over a distance function f(points) -> d."""
        from skimage.measure import marching_cubes
        import fast_simplification
        cell = cell / max(0.35, self.lod ** 0.5)
        ax = [np.arange(l, h + cell, cell) for l, h in zip(lo, hi)]
        X = np.stack(np.meshgrid(*ax, indexing='ij'), -1); D = f(X.reshape(-1, 3)).reshape(X.shape[:3])
        p, tr, nr, _ = marching_cubes(D, 0, spacing=(cell,) * 3); p = p + np.array(lo); tr = tr[:, ::-1]
        k = keep * (0.35 if self.lod < 0.5 else 1)
        if k < 1: p, tr = fast_simplification.simplify(p.astype(np.float32), tr.astype(np.int32), 1 - k)
        p = np.asarray(p, float); e = cell * 0.5
        g = np.stack([f(p + np.eye(3)[i] * e) - f(p - np.eye(3)[i] * e) for i in range(3)], 1); nr = norm(g)
        if (np.einsum('ij,ij->i', np.cross(p[tr[:, 1]] - p[tr[:, 0]], p[tr[:, 2]] - p[tr[:, 0]]), nr[tr[:, 0]]) > 0).mean() < 0.5: tr = tr[:, ::-1]
        W = w(p) if callable(w) else w
        an = np.abs(nr); UV = np.where((an[:, :1] > an[:, 1:2]) & (an[:, :1] > an[:, 2:]), p[:, [2, 1]], np.where(an[:, 1:2] > an[:, 2:], p[:, [0, 2]], p[:, [0, 1]])) * uv
        lay, ca, cb = layer, a, b
        if color is not None: lay, ca, cb = color(p)
        self.add(p, tr, UV, lay, ca, cb, W, nr, ao(p) if callable(ao) else ao)

    # --- finishing --------------------------------------------------------------------
    def mirror(self, start=0):
        """Copies the parts from index start on to the other side (x -> -x)."""
        def swap(n): return n[:-2] + ('_r' if n.endswith('_l') else '_l') if n.endswith(('_l', '_r')) else {'kusa_1': 'kusa_6', 'kusa_6': 'kusa_1', 'kusa_2': 'kusa_5', 'kusa_5': 'kusa_2', 'kusa_3': 'kusa_4', 'kusa_4': 'kusa_3'}.get(n, n)
        perm = [self.idx[swap(b)] for b in self.bones]
        for p in list(self.parts[start:]):
            q = dict(p); q['pos'] = p['pos'] * [-1, 1, 1]; q['nor'] = p['nor'] * [-1, 1, 1]; q['tri'] = p['tri'][:, ::-1]; q['w'] = p['w'][:, perm]; self.parts.append(q)

    def merged(self):
        out = {}
        for m in dict.fromkeys(p['mat'] for p in self.parts):
            ps = [p for p in self.parts if p['mat'] == m]; o = 0; tri = []
            for p in ps: tri.append(p['tri'] + o); o += len(p['pos'])
            d = {k: np.concatenate([p[k] for p in ps]) for k in ('pos', 'nor', 'uv', 'layer', 'a', 'b', 'w', 'ao')}
            d['tri'] = np.concatenate(tri)
            mo = [p['morph'] for p in ps if p['morph']]
            if mo:
                names = list(mo[0]); d['morph'] = {k: np.concatenate([p['morph'][k] if p['morph'] else np.zeros((len(p['pos']), 3)) for p in ps]) for k in names}
            out[m] = d
        return out

def vertex_normals(p, t):
    n = np.zeros_like(p, float); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return norm(n)

def body_tris(body, groups=('body',)):
    c = body.c; key = '_tris_' + '_'.join(groups)
    if key not in c:
        t = []
        for q, g in zip(c['F'], c['G']):
            if g in groups:
                v = [a for a, _ in q]; t.append(v[:3])
                if len(v) == 4: t.append([v[0], v[2], v[3]])
        c[key] = np.array(t)
    return c[key]

def subdivide(p, tr, attrs=()):
    e = np.concatenate([tr[:, [0, 1]], tr[:, [1, 2]], tr[:, [2, 0]]]); k, inv = np.unique(np.sort(e, 1), axis=0, return_inverse=True); inv = inv.ravel()
    n, m = len(p), len(tr); a, b, c = inv[:m] + n, inv[m:2 * m] + n, inv[2 * m:] + n
    t = np.concatenate([np.stack([tr[:, 0], a, c], 1), np.stack([a, tr[:, 1], b], 1), np.stack([c, b, tr[:, 2]], 1), np.stack([a, b, c], 1)])
    mid = lambda x: np.concatenate([x, (x[k[:, 0]] + x[k[:, 1]]) / 2])
    return mid(p), t, [mid(x) for x in attrs]

def relax(p, tr, it, lam=0.5, edge_only=False):
    e = np.concatenate([tr[:, [0, 1]], tr[:, [1, 2]], tr[:, [2, 0]]]); u, cnt = np.unique(np.sort(e, 1), axis=0, return_counts=True)
    bd = np.zeros(len(p), bool); bd[u[cnt == 1].ravel()] = True
    use = u[(cnt > 1)]; ub = u[cnt == 1]
    for _ in range(it):
        s = np.zeros_like(p); d = np.zeros(len(p))
        for ed, only in ((ub, bd),) if edge_only else ((use, ~bd), (ub, bd)):
            for i, j in ((0, 1), (1, 0)):
                k = only[ed[:, i]]; np.add.at(s, ed[k, i], p[ed[k, j]]); np.add.at(d, ed[k, i], 1)
        q = np.where(d[:, None] > 0, s / np.maximum(d, 1)[:, None], p); p = p + (q - p) * lam
    return p

def thin(d, keep):
    """Fewer triangles for distant figures; texture seams stay where they are."""
    import fast_simplification as fs
    q, t, col = fs.simplify(d['pos'].astype(np.float32), d['tri'].astype(np.int32), 1 - keep, return_collapses=True); q, t, mp = fs.replay_simplification(d['pos'].astype(np.float32), d['tri'].astype(np.int32), col)
    rep = np.zeros(len(q), int); ok = mp >= 0; rep[mp[ok][::-1]] = np.nonzero(ok)[0][::-1]
    o = {k: v[rep] for k, v in d.items() if k not in ('tri', 'morph', 'pos')}; o['pos'] = np.asarray(q, float); o['tri'] = np.asarray(t, int); return o

def bake_ao(meshes, extra=None, cell=0.012, strength=0.75):
    """Darkens crevices: occupancy of the surrounding surface on a blurred grid."""
    P = [d['pos'] for d in meshes.values()]; T = [d['tri'] for d in meshes.values()]
    S = []
    for p, t in zip(P, T): S += [p[t].mean(1), p]
    if extra is not None: S.append(extra)
    S = np.concatenate(S); lo = S.min(0) - 0.1; n = np.ceil((S.max(0) - lo + 0.1) / cell).astype(int)
    g = np.zeros(n, np.float32); i = ((S - lo) / cell).astype(int); g[i[:, 0], i[:, 1], i[:, 2]] = 1
    from scipy.ndimage import map_coordinates
    g1, g2 = gaussian_filter(g, 1.3), gaussian_filter(g, 3.5)
    for d in meshes.values():
        o = 0
        for G, r, k in ((g1, 0.022, 1.6), (g2, 0.06, 2.6)):
            o = o + k * map_coordinates(G, ((d['pos'] + d['nor'] * r - lo) / cell).T, order=1)
        d['ao'] = np.clip(d['ao'] * (1 - strength * np.clip(o - 0.12, 0, 1)), 0.12, 1)

def save(path, meshes, bones=None, meta=None):
    """JSON header + little endian arrays, each aligned to 4 bytes."""
    head = {'meshes': [], 'meta': meta or {}}
    if bones: head['bones'] = bones
    blob = bytearray()
    def put(a):
        o = len(blob); blob.extend(a.tobytes())
        while len(blob) % 4: blob.append(0)
        return o
    for name, d in meshes.items():
        tri = d['tri']; n = len(d['pos'])
        # order vertices by first use: better for the vertex cache and for gzip
        used, first = np.unique(tri.ravel(), return_index=True); order = used[np.argsort(first)]; mp = np.zeros(n, int); mp[order] = np.arange(len(order)); tri = mp[tri]
        d = {k: (v[order] if k not in ('tri', 'morph') else v) for k, v in d.items()}
        n = len(order); lo, hi = d['pos'].min(0), d['pos'].max(0); sz = np.maximum(hi - lo, 1e-6)
        q = np.zeros((n, 4), np.uint16); q[:, :3] = np.round((d['pos'] - lo) / sz * 65535)
        q[:, 3] = np.round(np.clip(d['ao'], 0, 1) * 65535)
        nn = np.zeros((n, 4), np.int8); nn[:, :3] = np.round(norm(d['nor']) * 127)
        m = {'name': name, 'n': n, 'lo': lo.round(5).tolist(), 'size': sz.round(5).tolist(), 'pos': put(q), 'nor': put(nn), 'uv': put(d['uv'].astype(np.float32)),
             'mat': put(np.stack([d['layer'], d['a'], d['b'], np.zeros(n)], 1).round().astype(np.uint8)), 'tris': len(tri)}
        if d.get('w') is not None:
            top = np.argsort(-d['w'], axis=1)[:, :4]; w = np.take_along_axis(d['w'], top, 1); w = w / w.sum(1, keepdims=True); wi = np.floor(w * 255).astype(int); wi[:, 0] += 255 - wi.sum(1)
            m['joints'] = put(top.astype(np.uint8)); m['weights'] = put(wi.astype(np.uint8))
        m['index'] = put(tri.astype(np.uint32 if n > 65535 else np.uint16)); m['wide'] = n > 65535
        if d.get('morph'):
            m['morph'] = {}
            for k, v in d['morph'].items():
                v = v[order]; s = max(np.abs(v).max(), 1e-6); a = np.zeros((n, 4), np.int8); a[:, :3] = np.round(v / s * 127); m['morph'][k] = [put(a), round(float(s), 6)]
        head['meshes'].append(m)
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    with open(path, 'wb') as f: f.write(gzip.compress(struct.pack('<4sI', b'HNZ1', len(h)) + h + bytes(blob), 9, mtime=0))
    return {m['name']: m['tris'] for m in head['meshes']}
