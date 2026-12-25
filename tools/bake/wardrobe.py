"""Everything a samurai wears, fitted to a Body. Each function adds one item
to a Mesh. Angles run from the front (0) towards the wearer's left (pi/2)."""
import numpy as np
from scipy.interpolate import RectBivariateSpline
from scipy.ndimage import gaussian_filter1d
from forge import *
PI, TAU = np.pi, 2 * np.pi
A = lambda *v: np.array(v, float)

class Fit:
    """Smooth surfaces around the body to build on."""
    def __init__(self, b):
        self.b = b; u = self.u = b.u; self.P = b.P
        ys = np.linspace(0.78, 1.47, 36) * u; n = 96; R, Z = [], []
        for y in ys: cz, r = b.ring(y, n, band=0.028); R.append(r); Z.append(cz)
        Z = gaussian_filter1d(np.array(Z), 1.5); R = gaussian_filter1d(np.array(R), 1.0, axis=0)
        th = np.linspace(0, TAU, n, endpoint=False); ext = 8
        thx = np.concatenate([th[-ext:] - TAU, th, th[:ext] + TAU]); Rx = np.concatenate([R[:, -ext:], R, R[:, :ext]], 1)
        self._r = RectBivariateSpline(ys, thx, Rx, s=0); self._z = lambda y: np.interp(y, ys, Z); self.y0, self.y1 = ys[0], ys[-1]
        self.hipy = b.P['spine_01'][1]
    def torso(self, y, th, off=0.0):
        y = np.asarray(y, float); th = np.asarray(th, float); r = self._r.ev(np.clip(y, self.y0, self.y1), np.mod(th, TAU)) + off
        return np.stack([np.sin(th) * r, y, self._z(y) + np.cos(th) * r], 1)
    def limb(self, a, b_, n=40, names=()):
        """Radius profile along a bone: function(t, angle) -> radius, and its frame."""
        P = self.P; o, e = P[a], P[b_]; d = e - o; ln = np.linalg.norm(d); d = d / ln
        x = norm(np.cross(d, A(0, 0, 1) if abs(d[2]) < 0.9 else A(0, 1, 0))); z = np.cross(x, d)
        ids = self.b.body_ids; W = self.b.W[ids]; m = W[:, [self.b.idx[k] for k in (names or (a,))]].sum(1) > 0.4; q = self.b.V[ids][m] - o
        t = q @ d / ln; ang = np.arctan2(q @ x, q @ z); r = np.linalg.norm(q - np.outer(q @ d, d), axis=1)
        ts = np.linspace(-0.05, 1.05, 23); av = np.array([np.percentile(r[np.abs(t - k) < 0.06], 80) if (np.abs(t - k) < 0.06).sum() > 4 else np.nan for k in ts])
        ok = ~np.isnan(av); av = gaussian_filter1d(np.interp(ts, ts[ok], av[ok]), 1.0)
        return dict(o=o, d=d, len=ln, x=x, z=z, r=lambda t: np.interp(t, ts, av))

def on_limb(L_, t, ang, off, squash=(1, 1)):
    t = np.asarray(t, float); r = L_['r'](t) + off
    return L_['o'] + np.outer(t * L_['len'], L_['d']) + np.outer(np.sin(ang) * r * squash[0], L_['x']) + np.outer(np.cos(ang) * r * squash[1], L_['z'])

# --- skin ---------------------------------------------------------------------------
MORPHS = {'blink': [('eyeBlinkLeft', 1), ('eyeBlinkRight', 1)],
          'angry': [('browDownLeft', 1), ('browDownRight', 1), ('noseSneerLeft', .8), ('noseSneerRight', .8), ('eyeSquintLeft', .6), ('eyeSquintRight', .6), ('mouthFrownLeft', .5), ('mouthFrownRight', .5)],
          'shout': [('jawOpen', .85), ('mouthStretchLeft', .5), ('mouthStretchRight', .5), ('mouthUpperUpLeft', .7), ('mouthUpperUpRight', .7)],
          'smile': [('mouthSmileLeft', .8), ('mouthSmileRight', .8), ('cheekSquintLeft', .5), ('cheekSquintRight', .5)]}
def skin(m, b, part, morph=False):
    """The bare body with its own UV map. part: head, hands, arms, torso, feet, all."""
    W = b.W; I = b.idx; g = lambda *n: sum(W[:, I[k]] for k in n)
    hands = W[:, [i for i, n in enumerate(b.bones) if n[:5] in ('hand_', 'thumb', 'index', 'middl', 'ring_', 'pinky')]].sum(1)
    P = b.P; V = b.V
    if part == 'head': mk = (g('head', 'neck') > 0.02) | ((V[:, 1] > P['neck'][1] - 0.20 * b.u) & (np.abs(V[:, 0]) < 0.15 * b.u) & (hands < .1))
    elif part == 'hands': mk = (hands > 0.02) | (np.linalg.norm(V - P['hand_l'], axis=1) < 0.09 * b.u) | (np.linalg.norm(V - P['hand_r'], axis=1) < 0.09 * b.u)
    elif part == 'arms': mk = (hands + g('lowerarm_l', 'lowerarm_r', 'upperarm_l', 'upperarm_r')) > 0.2
    elif part == 'feet': mk = V[:, 1] < 0.30 * b.u
    else: mk = np.ones(len(V), bool)
    c = b.c; tri, uvi, key = [], [], {}
    pos, uv = [], []
    groups = {'body'} | ({'helper-l-eye', 'helper-r-eye', 'helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue', 'helper-l-eyelashes-1', 'helper-r-eyelashes-1'} if part in ('head', 'all') else set())
    out = {'skin': ([], []), 'eye': ([], []), 'teeth': ([], []), 'lash': ([], [])}
    for q, gname in zip(c['F'], c['G']):
        if gname not in groups: continue
        ids = [a for a, _ in q]
        if gname == 'body' and not mk[ids].all(): continue
        k = 'skin' if gname == 'body' else 'eye' if gname.endswith('-eye') else 'lash' if 'lash' in gname else 'teeth'
        t, vs = out[k]; row = []
        for a, tt in q:
            j = key.get((k, a, tt))
            if j is None: j = key[(k, a, tt)] = len(vs); vs.append((a, tt))
            row.append(j)
        t.append(row[:3]); 
        if len(row) == 4: t.append([row[0], row[2], row[3]])
    MO = {}
    if morph:
        from body import target
        for name, lst in MORPHS.items(): MO[name] = sum(target(t) * w for t, w in lst) * b.k
    for k, (t, vs) in out.items():
        if not t: continue
        vi = np.array([a for a, _ in vs]); T = c['T'][[tt for _, tt in vs]].copy(); T[:, 1] = 1 - T[:, 1]
        p = V[vi]; mo = {n: d[vi] for n, d in MO.items()} if morph else None
        if k == 'skin': m.add(p, t, T, 'plain', 'skin', None, W[vi], b.N[vi], None, 'skin', mo)
        elif k == 'eye':
            for s, sx in (('l', 1), ('r', -1)):
                sel = p[:, 0] * sx > 0; idm = np.cumsum(sel) - 1; tt_ = np.array(t); tt_ = idm[tt_[sel[tt_].all(1)]]; q = p[sel]
                ct = b.J[f'joint-{s}-eye']; d = q - ct; n = norm(d); th = np.arccos(np.clip(n[:, 2], -1, 1)); az = np.arctan2(n[:, 1], n[:, 0]); r = th / 1.15 * 0.5  # iris in the middle
                m.add(q, tt_, np.stack([0.5 + np.cos(az) * r, 0.5 + np.sin(az) * r], 1), 'plain', 'skin', None, 'head', n, None, 'eye', {n_: d_[sel] for n_, d_ in mo.items()} if mo else None)
        elif k == 'teeth': m.add(p, t, p[:, :2] * 40, 'bone', 'horn', None, 'head', None, 0.7, 'uber', mo)
        elif 'female' in str(b.meta.get('sex')):
            up = (p[:, 1] > np.where(p[:, 0] > 0, b.J['joint-l-eye'][1], b.J['joint-r-eye'][1]) + .001)[np.array(t)].all(1); t = np.array(t)[up]
            if len(t): m.add(p, t, p[:, :2] * 40, 'hair', 'hair', None, 'head', b.N[vi], 0.3, 'uber', mo)

# --- hair -----------------------------------------------------------------------------
def scalp_mask(b, front=0.055, side=0.012):
    E = b.J['joint-l-eye']; u = b.u; hz = b.P['head'][2]
    def f(p, *_):
        # hairline: high over the forehead, down before the ear, low at the neck
        a = np.abs(np.arctan2(p[:, 0], p[:, 2] - hz + 0.01)); line = np.interp(a, [0, 0.5, 0.85, 1.05, 1.35, 1.7, 2.2, PI], np.array([front + .012, front, front - .018, front - .03, -0.012, 0.012, -0.045, -0.055]) * u) + E[1]
        ear = (np.abs(p[:, 0]) > 0.071 * u) & (p[:, 1] < E[1] + 0.022 * u) & (np.abs(p[:, 2] - hz + 0.0) < 0.045 * u)
        return (p[:, 1] > line) & ~ear & (p[:, 1] > b.P['neck'][1])
    return f
def hair_uv(b):
    H = b.P['hair_1']
    def f(p):
        d = p - H; ang = np.arctan2(d[:, 0], d[:, 1] + d[:, 2] * 0.3 + 1e-6); return np.stack([ang * 1.3, np.linalg.norm(d, axis=1) * 5], 1)
    return f
def lock(m, p0, d0, length, width, droop, bone, bend=(0, 0, 0), thick=0.35, seg=6, lay='hair', col='hair'):
    """One tapered lock of hair."""
    t = np.linspace(0, 1, seg)[:, None]; pts = p0 + d0 * length * t + A(0, -1, 0) * droop * length * t ** 2 + np.asarray(bend) * length * t ** 2
    m.tube(pts, width * (1 - t[:, 0] ** 1.6 * 0.92), 5, lay, col, w=bone, flat=(1, thick), uv=6, cap=False)
def hair(m, b, style='topknot', seed=1):
    rng = np.random.default_rng(seed); u = b.u; K = b.P['hair_1']; hz = b.P['head'][2]
    off = {'topknot': 0.007, 'wild': 0.012, 'bun': 0.007, 'long': 0.009, 'mane': 0.016}.get(style, 0.007) * u
    E = b.J['joint-l-eye'][1]
    fade = lambda p: off * np.clip((p[:, 1] - E + 0.075 * u) / (0.10 * u), 0.15, 1)
    m.skin_patch(b, scalp_mask(b), fade, 'hair', 'hair', uvfn=hair_uv(b), subdiv=1, keep=1, w='head', displace=lambda p: 0.0011 * u * np.sin(np.arctan2(p[:, 0], p[:, 2] - hz) * 60 + p[:, 1] * 50))
    top = K + A(0, 0.022, 0.012) * u
    # strands lifted at the hairline
    n = int(46 * max(m.lod, 0.3))
    for i in range(n):
        a = rng.uniform(-1.5, 1.5); q = A(np.sin(a) * 0.074 * u, E + (0.072 - 0.035 * abs(a)) * u, hz + np.cos(a) * 0.088 * u); _, j = b.tree.query(q); s = b.V[b.body_ids][j]; d = norm(top - s + A(0, 0.03, 0) * u)
        if style == 'wild': lock(m, s, norm(A(np.sin(a) * .9, 0.30, np.cos(a) * .5) + rng.normal(0, .18, 3)), rng.uniform(.04, .09) * u, 0.0045 * u, 1.5, 'head', A(np.sin(a) * .3, 0, -.7) + rng.normal(0, .12, 3))
        else: lock(m, s + d * 0.004, d, rng.uniform(.06, .1) * u, 0.0035 * u, -0.25, 'head')
    if style == 'cap': return
    if style in ('topknot', 'bun'):
        m.tube([top + A(0, -.012, 0) * u, top + A(0, .012, -.004) * u], 0.0145 * u, 10, 'plain', 'cord', w='hair_1', uv=60)
        c = [top + A(0, .008, -.002) * u, top + A(0, .034, -.012) * u, top + A(0, .042, .012) * u, top + A(0, .034, .05) * u, top + A(0, .026, .078) * u] if style == 'topknot' else [top + A(0, .005, 0) * u, top + A(0, .03, -.01) * u, top + A(0, .046, -.012) * u, top + A(0, .056, -.012) * u]
        c = np.array(c); t = np.linspace(0, 1, 12); tt = np.linspace(0, 1, len(c)); pts = np.stack([np.interp(t, tt, c[:, k]) for k in range(3)], 1); pts = gaussian_filter1d(pts, 1, axis=0, mode='nearest')
        m.tube(pts, np.interp(t, [0, .15, .5, .9, 1], np.array([.010, .014, .013, .012, .009] if style == 'topknot' else [.012, .026, .03, .02, .004])) * u, 10, 'hair', 'hair', w='hair_1', flat=(1.15, .8), uv=8)
    else:
        L_ = {'wild': .30, 'long': .55, 'mane': .5}[style] * u; B = K + A(0, -.02, -.01) * u
        if style == 'wild': m.tube([top, top + A(0, .012, -.012) * u], 0.016 * u, 9, 'plain', 'cord', w='hair_1', uv=60)
        for i in range(int((34 if style == 'wild' else 64) * max(m.lod, .3))):
            a = rng.uniform(-1, 1); o = (top + A(rng.normal(0, .008), rng.normal(0, .008), -.01) * u) if style == 'wild' else B + A(np.sin(a * 1.5) * .082, rng.uniform(-.05, .05), -np.cos(a * 1.5) * .02 + .02) * u
            d = norm(A(a * .5, .5 if style == 'wild' else -.6, -1)); n_ = 8; t = np.linspace(0, 1, n_)[:, None]; ln = L_ * rng.uniform(.7, 1.1)
            pts = o + d * ln * .35 * t ** .8 + A(a * .10, -1, .10) * ln * t ** 1.4 + rng.normal(0, .02, 3) * u * t
            w = np.zeros((n_ * (max(3, m.seg(5, 3)) + 1), len(m.bones)))
            m.tube(pts, np.interp(t[:, 0], [0, .2, 1], [.006, .011, .001]) * u, 5, 'hair', 'hair', w=lambda p, o=o, ln=ln: _two(m, p, 'hair_1', 'hair_2', np.clip((o[1] - p[:, 1]) / ln * 1.6 - .2, 0, 1)), flat=(1.2, .5), uv=5, cap=False)
def _two(m, p, a, b, t):
    W = np.zeros((len(p), len(m.bones))); W[:, m.idx[a]] = 1 - t; W[:, m.idx[b]] = t; return W
def beard(m, b, style='goatee', seed=3, col='hair'):
    rng = np.random.default_rng(seed); u = b.u; V = b.V[b.body_ids]; M = b.J['joint-mouth']; E = b.J['joint-l-eye']; cz = V[(np.abs(V[:, 0]) < .004 * u) & (np.abs(V[:, 1] - (E[1] - .10 * u)) < .008 * u)][:, 2].max()
    n = {'goatee': 130, 'full': 380, 'long': 230}[style]; chin = E[1] - .105 * u
    for i in range(int(n * max(m.lod, .3))):
        if rng.random() < (.36 if style != 'full' else .25):  # moustache
            s = rng.choice([-1, 1]); f = rng.random(); q = A(s * (.004 + .024 * f) * u, E[1] - (.066 + .014 * f ** 2) * u, cz + .02 * u); d = norm(A(s * .8, -.75, .15)); ln = rng.uniform(.018, .034) * u * (1.6 if style == 'long' else 1)
        else:
            sp = {'goatee': .018, 'full': .062, 'long': .03}[style]; f = rng.uniform(-1, 1); q = A(f * sp * u, chin + (abs(f) ** 2) * (.055 if style == 'full' else .012) * u + rng.uniform(-.006, .010) * u, cz + (.01 - .055 * abs(f) * (style == 'full')) * u); d = norm(A(f * .35, -1, .22)); ln = rng.uniform(.6, 1) * {'goatee': .045, 'full': .05, 'long': .19}[style] * u
        dd, j = b.tree.query(q, k=4); dd = 1 / (dd + 1e-4) ** 2; s_ = (V[j] * dd[:, None]).sum(0) / dd.sum(); lock(m, s_, d, ln, rng.uniform(.0011, .0020) * u, .25, 'head', (0, 0, -.12), .6, 5, col=col)

# --- cloth -----------------------------------------------------------------------------
def folds(th, y, seed=0, amp=1.0):
    """Soft diagonal creases."""
    return amp * (0.0035 * np.sin(th * 7 + y * 21 + seed) + 0.0025 * np.sin(th * 13 - y * 34 + seed * 2) + 0.002 * np.sin(th * 3 + y * 55 + seed))
def kimono(m, b, F, layer='plain', col='cloth', pat='pattern', off=0.014, bottom=0.965, neck_y=1.17, collar='cloth2', under='cloth2', sleeves='long', uv=5, tight=False, vneck=0.052):
    u = F.u; P = b.P; ny = neck_y * u; top = P['neck'][1] - .045 * u
    drop = ('hand_l', 'hand_r')
    W = lambda p: b.weights(p, sigma=.05, drop=drop)
    # opening: from the collar bones to the belt, a deep V in front
    ytop = lambda th: np.interp(np.abs(np.angle(np.exp(1j * th))), [0, .30, .55, .8, PI / 2, 2.4, PI], np.array([ny / u, ny / u + .075, 1.36, 1.425, 1.44, 1.468, 1.475])) * u
    def f(uu, v):
        th = uu * TAU; y0 = bottom * u; y = ytop(th) + (y0 - ytop(th)) * v; p = F.torso(y, th, (off - .020 * smooth(.16, 0, v)) * u + folds(th, y / u, 1, .5 if tight else 1) * u)
        sh = smooth(1.36 * u, 1.47 * u, y); p[:, 0] *= 1 - .42 * sh * np.abs(np.sin(th)) ; p[:, 2] = p[:, 2] * (1 - .12 * sh) - .012 * u * sh; return p
    m.surf(f, 72, 22, layer, col, pat, W, closed=True, uv=(TAU * .15 * uv / u, .65 * uv), flip=True)
    # shoulders: yoke over the trapezius taken from the skin itself
    Vb = b.V[b.body_ids]; Vb = Vb[(np.abs(Vb[:, 2] - P['neck'][2]) < .03 * u) & (Vb[:, 1] < P['neck'][1] + .02 * u)]; xs = np.linspace(.05, .26, 12) * u; yr = np.array([Vb[np.abs(np.abs(Vb[:, 0]) - x) < .02 * u][:, 1].max() for x in xs]); ridge = lambda p: np.interp(np.abs(p[:, 0]), xs, yr)
    yok = lambda p, *_: (p[:, 1] > 1.20 * u) & ((np.abs(p[:, 0]) > np.interp(p[:, 1] / u, [ny / u, ny / u + .12, 1.40, 1.48], [.0, .034, .062, .080]) * u) | (p[:, 2] < P['neck'][2])) & (np.abs(p[:, 0]) < .27 * u) & (p[:, 1] < P['neck'][1] + .012 * u) & (np.hypot(p[:, 0], p[:, 2] - P['neck'][2] + .015) > .070 * u)
    m.skin_patch(b, yok, off * 1.05 * u, layer, col, pat, uvfn=lambda p: np.stack([p[:, 0], np.where(p[:, 2] > P['neck'][2], p[:, 1], 2 * ridge(p) - p[:, 1]) - p[:, 2]], 1) * uv, w=W, subdiv=1)
    # collars: under robe first, then the outer one, left over right
    for k, (c, w_, o, sh) in enumerate(((under, .020, .010, .012), (collar, .034, .019, 0))):
        for s in (1, -1):
            t = np.linspace(0, 1 if s > 0 else .735, 26); pts = []
            for q in t:
                # neck back -> over the shoulder -> diagonally to the opposite hip
                th = s * np.interp(q, [0, .18, .32, .5, .72, 1], [PI, 2.2, 1.35, .62, .12, -.62]); r = np.interp(q, [0, .18, .32], [.066, .072, .083]) * u
                y = np.interp(q, [0, .18, .32, .5, .72, 1], [1.505, 1.50, 1.468, 1.395, 1.245, 1.03]) * u + sh * u * (q < .7)
                if q < .32: pt = A(np.sin(th) * r, y, P['neck'][2] - .012 * u + np.cos(th) * r * 1.0)
                else:
                    a = F.torso([min(y, F.y1)], [th], (o + (.006 if s > 0 else 0)) * u)[0]; f0 = smooth(.32, .46, q); bpt = A(np.sin(th) * .083 * u, y, P['neck'][2] - .012 * u + np.cos(th) * .083 * u); pt = bpt * (1 - f0) + a * f0
                pts.append(pt)
            pts = gaussian_filter1d(np.array(pts), 1.0, axis=0, mode='nearest'); tg = norm(np.gradient(pts, axis=0)); out = norm(pts - A(0, 1, P['neck'][2] - .01) * [[0, 1, 1]] * np.stack([np.ones(26), pts[:, 1], np.ones(26)], 1)); side = norm(np.cross(tg, out)) 
            m.ribbon(pts, w_ * u, side * s, 'plain', c, w=W, thick=.0035 * u, uv=uv * 2)
    if sleeves == 'none': return  # armour sleeves take over
    for s in ('l',):
        st = len(m.parts); up = F.limb('upperarm_l', 'lowerarm_l'); lo = F.limb('lowerarm_l', 'hand_l'); el = P['lowerarm_l']; o = P['upperarm_l']; h = P['hand_l']
        wide = {'long': 1.0, 'wide': 1.7, 'tight': 0.0, 'short': .55, 'tied': .35}[sleeves]; endt = {'long': 1.72, 'wide': 1.86, 'tight': 1.98, 'short': 1.12, 'tied': 1.02}[sleeves]
        def g(uu, v):
            th = uu * TAU; t = -.16 + v * (endt + .16); a = np.clip(t, None, 1); c = np.where(t[:, None] <= 1, o + (el - o) * t[:, None], el + (h - el) * (t[:, None] - 1)); k = smooth(.7, 1.3, t)[:, None]; d = norm((el - o) * (1 - k) + (h - el) * k)
            x = norm(np.cross(d, A(0, 0, 1) + d * .01)); x = np.where((x[:, 1] > 0)[:, None], -x, x); down = norm(np.cross(d, np.cross(A(0, -1, 0) + 0 * d, d))); sd = np.cross(d, down)
            r = np.where(t < 1, up['r'](t), lo['r'](t - 1)); cr = folds(th * 1.0, t * .28, 3, 1.4 if wide else .8) * u
            sw = wide * smooth(-.1, endt, t); drape = np.clip(np.cos(th), 0, 1) ** 1.2; R = r + ((.014 + .012 * sw) * u + cr) * (.5 + .5 * smooth(.05, .5, t))
            shd = smooth(.20, -.16, t); R = R * (1 - .42 * shd)
            return c + down * (np.cos(th) * R + drape * sw * .15 * u)[:, None] + sd * (np.sin(th) * R * (1 - .25 * sw * drape))[:, None]
        def Ws(p):
            w = b.weights(p, sigma=.06, drop=('hand_l', 'thumb_01_l')); far = np.zeros(len(p))
            if wide > .3 and endt > 1.3:
                ax = el + np.clip(((p - el) @ (h - el)) / ((h - el) @ (h - el)), 0, 1)[:, None] * (h - el); far = smooth(.05 * u, .17 * u, ax[:, 1] - p[:, 1]) * .8
            W2 = w * (1 - far[:, None]); W2[:, m.idx['sleeve_l']] += far; return W2
        m.surf(g, 30, 26, layer, col, pat, Ws, closed=True, uv=(.5 * uv, .6 * uv), thick=.004 * u if wide else .003 * u, back=('plain', under, None), rim=('plain', under, None))
        m.mirror(st)
def obi(m, b, F, col='cloth2', layer='plain', y=1.03, h=.085, off=.026, knot='back', ends=True, pat='pattern'):
    u = F.u; W = {'spine_01': .6, 'pelvis': .4}
    for k in range(3 if h > .06 else 1):
        n = 3 if h > .06 else 1; hh = h / n * 1.12; yc = y + (k - (n - 1) / 2) * h / n
        m.surf(lambda uu, v, yc=yc, hh=hh, k=k: F.torso((yc + (0.5 - v) * hh + .004 * np.sin(uu * TAU + k)) * u, uu * TAU, (off + .003 * k + .006 * np.sin(v * PI) ** .6) * u), 56, 4, layer, col, pat, W, closed=True, uv=(6, hh * 9), flip=True)
    a = PI if knot == 'back' else .35; c = F.torso([y * u], [a], (off + .016) * u)[0]; d = norm(A(np.sin(a), 0, np.cos(a)))
    m.sdf(lambda p: np.sqrt((((p - c) / (A(.034, .030, .02) * u)) ** 2).sum(1)) * .02 * u - .02 * u + .002 * np.sin(p[:, 0] * 180 / u), c - .06 * u, c + .06 * u, .006 * u, layer, col, pat, 'obi_1' if knot == 'back' else 'pelvis', uv=10)
    if ends:
        for s in (-1, 1):
            t = np.linspace(0, 1, 8)[:, None]; pts = c + A(s * .035, -.27, 0) * u * t + d * (.02 + .03 * np.sin(t * PI)) * u; b1 = ('obi_1', 'obi_2') if knot == 'back' else ('pelvis', 'pelvis')
            m.ribbon(pts, .042 * u, A(1, 0, .15 * s), layer, col, pat, lambda p, c=c: _two(m, p, *b1, np.clip((c[1] - p[:, 1]) / (.27 * u), 0, 1)) if b1[0] != b1[1] else 'pelvis', .004 * u, 8)
def hakama(m, b, F, layer='plain', col='cloth2', pat='pattern', length=.075, flare=1.0, uv=5, gather=False, top=1.03):
    """Wide pleated trousers; gather: tied below the knee, as under armour."""
    u = F.u; P = b.P; st = len(m.parts); hip, kn, an = P['thigh_l'], P['calf_l'], P['foot_l']
    y0, y1 = top * u, (length if not gather else kn[1] / u - .10) * u
    def f(uu, v):
        th = uu * TAU; y = y0 + (y1 - y0) * v; tt = (hip[1] - y) / (hip[1] - an[1])
        cx = np.interp(y, [an[1], kn[1], hip[1], y0], [an[0], kn[0] * .97, hip[0] * .92, hip[0] * .72]); cz = np.interp(y, [an[1], kn[1], hip[1], y0], [an[2] + .02 * u, kn[2], hip[2] + .012 * u, F._z(y0)])
        r = np.interp(y / u, [0, .3, .5, .7, .86, .95, 1.03], [.165, .155, .142, .130, .124, .115, .100]) * (1 + (flare - 1) * np.clip(1 - y / u, 0, 1)) * u
        if gather: r = np.interp((y - y1) / u, [0, .02, .06, .16, .34, .5, .7], [.066, .074, .108, .122, .124, .118, .10]) * u
        pl = np.abs(((th * 7 / PI + .25) % 1) - .5) * 2; amp = (.016 + .012 * v) * (1 - .3 * smooth(.35, 0, v)) if not gather else .008 + .010 * smooth(.6, 1, v)
        r = r + (pl - .5) * amp * u * (1.2 if not gather else 1) + folds(th, y / u, 5, 1.6) * u
        x = cx + np.sin(th) * r * .96; z = cz + np.cos(th) * r * 1.08
        inner = x < .004 * u; x = np.where(inner, .004 * u + (x - .004 * u) * .12, x)
        k = smooth(.86 * u, 1.02 * u, y)[:, None]; T_ = F.torso(y, np.arctan2(x, z - F._z(y)), .020 * u + (pl - .5) * .006 * u); q = np.stack([x, y, z], 1); tor = np.where((x > .012 * u)[:, None], T_, q); return q * (1 - k) + tor * k
    def W(p):
        w = b.weights(p, sigma=.10, only=('pelvis', 'spine_01', 'thigh_l', 'calf_l')); t = smooth(1.0 * u, .80 * u, p[:, 1])
        o = np.zeros_like(w); o[:, m.idx['pelvis']] = 1 - t * .92; o[:, m.idx['thigh_l']] = t * .92; k = smooth(kn[1] + .09 * u, kn[1] - .11 * u, p[:, 1]); mv = o[:, m.idx['thigh_l']] * k; o[:, m.idx['thigh_l']] -= mv; o[:, m.idx['calf_l']] += mv; return o
    m.surf(f, 84, 26, layer, col, pat, W, closed=True, uv=(.95 * uv, .95 * uv), thick=.004 * u, flip=True, ao=lambda uu, v: .62 + .38 * np.abs((((uu * TAU) * 7 / PI + .25) % 1) - .5) * 2)
    m.mirror(st)
    if not gather:  # waist board and ties
        m.surf(lambda uu, v: F.torso((1.045 + .055 * (1 - v)) * u, PI + (uu - .5) * (1.15 - .25 * (1 - v)), .036 * u), 12, 2, layer, col, pat, {'spine_01': .7, 'pelvis': .3}, thick=.006 * u, uv=(1, .3), flip=True)
        for yy, o in ((1.035, .032), (1.015, .034)): m.surf(lambda uu, v, yy=yy, o=o: F.torso((yy + .012 * (.5 - v)) * u, uu * TAU, o * u), 48, 1, 'plain', col, None, {'spine_01': .5, 'pelvis': .5}, closed=True, uv=(6, .2), thick=.003 * u, flip=True)
def foot_shape(b, s=1):
    V = b.V[b.body_ids]; f = V[(V[:, 1] < .035 * b.u) & (V[:, 0] > 0)]; return f
def tabi(m, b, F, col='cloth2', high=.30, straw='straw', cords='straw', wraps=None):
    u = F.u; st = len(m.parts); P = b.P
    W = b.W; toe = lambda p, *_: (p[:, 1] < high * u) & (p[:, 0] > 0) & (p[:, 2] < P['ball_l'][2] + .012 * u)
    m.skin_patch(b, toe, .0045 * u, wraps or 'plain', col, 'cord' if wraps else None, uv=9, displace=(lambda p: .0018 * u * np.sin(p[:, 1] / u * 170 + p[:, 0] / u * 55)) if wraps else None)
    f = foot_shape(b); f2 = f[:, [0, 2]]
    from scipy.spatial import ConvexHull
    h = ConvexHull(f2); ring = f2[h.vertices]; c = ring.mean(0); a = np.arctan2(ring[:, 0] - c[0], ring[:, 1] - c[1]); o = np.argsort(a); th = np.linspace(-PI, PI, 41); r = np.interp(th, np.r_[a[o] - TAU, a[o], a[o] + TAU], np.tile(np.linalg.norm(ring - c, axis=1)[o], 3)) + .006 * u; r = gaussian_filter1d(r[:-1], 1, mode='wrap'); r = np.r_[r, r[0]]
    zb = P['ball_l'][2] - .012 * u; ws = lambda p: _two(m, p, 'foot_l', 'ball_l', smooth(zb - .02 * u, zb + .02 * u, p[:, 2]))
    def sole(uu, v):
        t = uu * TAU - PI; rr = np.interp(t, th, r); k = np.interp(v, [0, .25, .75, 1], [0, 1, 1, 0]); y = np.interp(v, [0, .25, .75, 1], [.010, .010, -.012, -.012]) * u; return np.stack([c[0] + np.sin(t) * rr * k, y, c[1] + np.cos(t) * rr * k], 1)
    m.surf(sole, 28, 3, 'straw', straw, 'cord', ws, closed=True, uv=(4, 1), out='c')
    # one hood over the toes, split beside the big toe
    zb0 = P['ball_l'][2]; V0 = b.V[b.body_ids]; V0 = V0[(V0[:, 0] > 0) & (V0[:, 1] < .12 * u)]; zs = np.linspace(zb0 - .034 * u, V0[:, 2].max() + .004 * u, 16)
    row = [V0[np.abs(V0[:, 2] - z) < .010 * u] for z in zs]; hs, xl, xr = [gaussian_filter1d(np.array(q), 1.2, mode='nearest') for q in ([q[:, 1].max() for q in row], [q[:, 0].min() for q in row], [q[:, 0].max() for q in row])]
    def hood(uu, v):
        ph = (uu - .5) * PI; z = zs[0] + (zs[-1] - zs[0]) * np.sin(v * PI / 2) ** .8; g_ = lambda a: np.interp(z, zs, a); end = np.sqrt(np.clip(1 - np.clip((v - .72) / .28, 0, 1) ** 2, 0, 1)) * .75 + .25 * (v < .999); mid, wd = (g_(xl) + g_(xr)) / 2, (g_(xr) - g_(xl)) / 2 + .004 * u
        c_ = np.sin(ph); gr = np.exp(-((c_ + .22) / .07) ** 2) * smooth(.45, .75, v); return np.stack([mid + c_ * wd * (.55 + .45 * end), .003 * u + (g_(hs) + .004 * u) * end * np.cos(ph) ** .55 * (1 - .55 * gr), z - .022 * u * gr * v], 1)
    m.surf(hood, 30, 14, 'plain', col, None, ws, uv=(1, .8), out=(0, 1, .2))
    # cords over the instep and round the ankle
    def over(z, up_): 
        q = []
        for ph in np.linspace(-1.75, 1.75, 11):
            d = A(np.sin(ph), np.cos(ph), 0); s = f[np.abs(f[:, 2] - z) < .02 * u] if False else None; V = b.V[b.body_ids]; s = V[(V[:, 0] > 0) & (np.abs(V[:, 2] - z) < .014 * u) & (V[:, 1] < up_ * u)]; cc = A(s[:, 0].mean(), .03 * u, z); q.append(cc + d * (((s - cc) @ d).max() + .008 * u))
        return np.array(q)
    if m.lod > .4:
        for z in (P['ball_l'][2] + .015 * u, P['ball_l'][2] - .045 * u): m.tube(over(z, .10), .0042 * u, 5, 'straw', cords, w=ws, uv=20)
        V = b.V[b.body_ids]; t = np.linspace(0, TAU, 21); q = []
        for ph in t: 
            s = V[(V[:, 0] > 0) & (np.abs(V[:, 1] - .095 * u) < .012 * u)]; cc = A(s[:, 0].mean(), .095 * u, s[:, 2].mean()); d = A(np.sin(ph), 0, np.cos(ph)); q.append(cc + d * (((s - cc) @ d).max() + .008 * u))
        m.tube(q, .0045 * u, 5, 'straw', cords, w={'foot_l': .6, 'calf_l': .4}, closed=True, uv=20)
    m.mirror(st)

# --- armour ------------------------------------------------------------------------------
def crest(m, c, n, up, r, col, bone, kind='tomoe', depth=.004):
    """A clan badge: a gold disc with raised figures."""
    n = norm(n); x = norm(np.cross(up, n)); y = np.cross(n, x); fr_ = lambda px, py, pz: c + np.outer(px, x) + np.outer(py, y) + np.outer(pz, n)
    m.surf(lambda uu, v: fr_(np.sin(uu * TAU) * r * np.interp(v, [0, .82, .9, 1], [0, .86, .95, 1]), np.cos(uu * TAU) * r * np.interp(v, [0, .82, .9, 1], [0, .86, .95, 1]), depth * np.interp(v, [0, .82, .9, 1], [.7, .55, 1, 0])), 28, 4, 'steel', col, None, bone, closed=True, uv=(1, 1), out=n)
    if m.lod < .4: return
    for i in range(3):
        a = i * TAU / 3
        if kind == 'tomoe':  # three commas
            t = np.linspace(0, 1, 10); rr = r * (.40 + .32 * t); aa = a + t * 2.0; m.tube(fr_(np.sin(aa) * rr, np.cos(aa) * rr, np.full(10, depth)), r * .22 * (1 - t) ** .7 + r * .01, 7, 'lacquer', 'lacquer', w=bone, up=n, flat=(1, .45))
        elif kind == 'aoi':  # three hollyhock leaves
            t = np.linspace(-1, 1, 11)
            for k in np.linspace(.2, 1, 4): m.tube(fr_(np.sin(a + t * .52 * k) * r * (.18 + .62 * (1 - .28 * np.abs(t) ** 2.4)) * (.35 + .65 * k), np.cos(a + t * .52 * k) * r * (.18 + .62 * (1 - .28 * np.abs(t) ** 2.4)) * (.35 + .65 * k), np.full(11, depth)), r * .035, 5, 'lacquer', 'lacquer', w=bone, up=n)
        else:  # diamond flower
            for s in (1, -1): t = np.linspace(0, 1, 4); m.tube(fr_(np.sin(a * 1.0 + s * .3 * t) * r * .75 * (1 - .4 * t), np.cos(a + s * .3 * t) * r * .75 * (1 - .4 * t), np.full(4, depth)), r * .06, 5, 'lacquer', 'lacquer', w=bone, up=n)
def cuirass(m, b, F, laced=True, plate='lacquer', lace='lace', emblem='tomoe', n=6, off=.030):
    u = F.u; W = lambda p: b.weights(p, sigma=.12, only=('spine_01', 'spine_02', 'spine_03'))
    arm = lambda th: np.interp(np.abs(np.angle(np.exp(1j * th))), [0, .75, 1.15, PI / 2, 2.0, 2.45, PI], [1.352, 1.335, 1.285, 1.262, 1.285, 1.35, 1.375]) * u
    bot = 1.015 * u
    f = lambda uu, v: F.torso(arm(uu * TAU) + (bot - arm(uu * TAU)) * v, uu * TAU, (off + .006 * np.sin(v * PI)) * u)
    m.lames(f, n, 72, W, plate, lace, width=1.05 * u, closed=True, laced=laced, lip=.0065 * u, trim='gold', flip=True, cord2=('lace2', 'last'))
    m.tube(f(np.linspace(0, 1, 61), np.zeros(61)), .0045 * u, 6, 'leather', 'cord', w=W, closed=True)
    # chest plate, back plate and shoulder straps
    for a, half, y1, y0 in ((0, .62, 1.425, 1.335), (PI, .72, 1.455, 1.355)):
        g = lambda uu, v, a=a, half=half, y1=y1, y0=y0: F.torso((y0 + (y1 - y0) * v * (1 - .16 * np.abs(2 * uu - 1) ** 3)) * u, a + (uu - .5) * 2 * half * (1 - .15 * v), (off + .004) * u)
        m.surf(g, 26, 6, 'lacquer', plate, None, 'spine_03', thick=.004 * u, uv=(2, .6), flip=False, rim=('steel', 'gold', None))
        e = np.concatenate([g(np.zeros(6), np.linspace(0, 1, 6)), g(np.linspace(0, 1, 22), np.ones(22)), g(np.ones(6), np.linspace(1, 0, 6))]); m.tube(e, .0035 * u, 5, 'steel', 'gold', w='spine_03')
    st = len(m.parts); q = []
    c0, c1 = F.torso([1.40 * u], [.46], (off + .012) * u)[0], F.torso([1.43 * u], [PI - .42], (off + .010) * u)[0]
    top = A(.096 * u, 1.492 * u, b.P['upperarm_l'][2] + .004 * u); t = np.linspace(0, 1, 15)[:, None]; pts = c0 * (1 - t) ** 2 + 2 * t * (1 - t) * (top * 2 - (c0 + c1) / 2) + c1 * t ** 2; pts[:, 1] = np.maximum(pts[:, 1], 0)
    m.ribbon(pts, .052 * u, A(1, .22, 0), 'lacquer', plate, None, {'spine_03': .75, 'clavicle_l': .25}, .006 * u, 10); 
    for sd in (-1, 1): m.tube(pts + norm(A(1, .22, 0)) * sd * .026 * u, .003 * u, 5, 'steel', 'gold', w={'spine_03': .75, 'clavicle_l': .25})
    for k in (1, 13): m.tube([pts[k] + A(-.016, .006, 0) * u, pts[k] + A(.016, .008, 0) * u], .0055 * u, 6, 'horn' if False else 'bone', 'horn', w='spine_03')
    m.mirror(st)
    if emblem: c = F.torso([1.385 * u], [0], (off + .010) * u)[0]; crest(m, c, A(0, .12, 1), A(0, 1, 0), .030 * u, 'crest', 'spine_03', emblem)
def tassets(m, b, F, n=5, laced=True, length=.335, plate='lacquer', lace='lace'):
    """Seven hanging skirt panels, each on its own bone."""
    u = F.u; y0 = 1.0 * u
    for i in range(7):
        a = TAU * i / 7; hw = TAU / 14 * .93; ln = length * u * (1 if i not in (0,) else .97)
        def f(uu, v, a=a):
            th = a + (uu - .5) * 2 * hw * (1 + .10 * v); base = F.torso(np.full(len(uu), y0), th, .040 * u); d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); return base + d * (.010 + .100 * v ** 1.1)[:, None] * u + A(0, -1, 0) * (v * ln)[:, None]
        m.lames(f, n, 12, f'kusa_{i}', plate, lace, width=.16 * u, lip=.0055 * u, laced=laced, trim='gold', flip=True, cord2=('lace2', 'last'))
        for uu in (.2, .5, .8): 
            if m.lod > .4: p1 = f(np.array([uu]), np.array([.05]))[0]; p0 = F.torso([1.035 * u], [a + (uu - .5) * 2 * hw], .034 * u)[0]; m.tube([p0, (p0 + p1) / 2 + norm(p1 - A(0, p1[1], 0)) * .006 * u, p1], .0035 * u, 5, 'plain', lace, w={'pelvis': .5, f'kusa_{i}': .5}, uv=40)
def sode(m, b, F, n=7, w=.225, h=.285, laced=True, plate='lacquer', lace='lace', side='both'):
    u = F.u; st = len(m.parts); P = b.P; s = P['upperarm_l']; d = norm(P['lowerarm_l'] - s); out = norm(np.cross(np.cross(d, A(1, .6, 0)), d)); fwd = np.cross(out, d); fwd = fwd if fwd[2] > 0 else -fwd
    o = s + out * .074 * u - d * .052 * u
    def f(uu, v): 
        a = (uu - .5) * 2; return o + np.outer(v * h * u, d) + np.outer(a * w / 2 * u * (1 + .06 * v), fwd) - np.outer((a ** 2) * (.036 - .010 * v) * u, out) + np.outer((.010 * v + .012 * np.sin(v * PI)) * u, out)
    ori = f(np.array([.5]), np.array([.5]))[0]
    m.lames(f, n, 18, 'sode_l', plate, lace, width=w * u, lip=.006 * u, laced=laced, trim='gold', flip=False, cord2=('lace2', 'last'))
    # curved top plate with gold rim
    g = lambda uu, v: f(uu, np.zeros_like(uu)) - np.outer((.030 * v) * u, d) - np.outer(.022 * v ** 2 * u, out)
    m.surf(g, 18, 4, 'lacquer', plate, None, 'sode_l', thick=.004 * u, uv=(1.5, .3)); m.tube(g(np.linspace(0, 1, 18), np.ones(18)), .0038 * u, 6, 'steel', 'gold', w='sode_l')
    for uu in (.25, .75): p = g(np.array([uu]), np.array([.6]))[0]; q = A(.10 * u, 1.478 * u, p[2] * .7); m.tube([p, (p + q) / 2 + A(0, .022, 0) * u, q], .0045 * u, 6, 'plain', 'lace2', w={'sode_l': .5, 'spine_03': .5}, uv=40)
    m.mirror(st)
def kote(m, b, F, plate='lacquer', cloth='cloth', upper=True, layer='asanoha', splints=True, mail=True):
    u = F.u; st = len(m.parts); P = b.P; up, lo = F.limb('upperarm_l', 'lowerarm_l'), F.limb('lowerarm_l', 'hand_l'); W = lambda p: b.weights(p, sigma=.05, drop=('hand_l', 'thumb_01_l'))
    # which way the forearm's outside faces
    outw = norm(A(1, .55, -.25)); ang0 = np.arctan2(outw @ lo['x'], outw @ lo['z'])
    m.surf(lambda uu, v: on_limb(lo, -.06 + 1.08 * v, uu * TAU, (.008 + .003 * np.sin(v * 60 + uu * 9)) * u), 26, 16, layer, cloth, 'pattern', W, closed=True, uv=(1.6, 1.5), flip=False)
    if upper: m.surf(lambda uu, v: on_limb(up, -.10 + 1.18 * v, uu * TAU, (.013 + .004 * np.sin(v * 24 + uu * 13)) * u), 26, 14, 'mail' if mail else layer, 'cloth2' if mail else cloth, 'steel' if mail else 'pattern', W, closed=True, uv=(3.2, 3) if mail else (2, 1.6))
    if splints:
        for i in range(7):
            a = ang0 + (i - 3) * .42; ln = 1 - abs(i - 3) * .05
            m.surf(lambda uu, v, a=a, ln=ln: on_limb(lo, .10 + .78 * ln * v, a + (uu - .5) * .30, (.0115 + .004 * np.sin(uu * PI) + .0015 * np.sin(v * PI)) * u), 4, 8, 'lacquer', plate, None, 'lowerarm_l', thick=.0035 * u, uv=(.3, 1.5), rim=('steel', 'gold', None))
        m.sdf(lambda p, c=on_limb(lo, np.array([-.02]), np.array([ang0]), .010 * u)[0]: np.linalg.norm((p - c) / A(1, 1, 1), axis=1) - .034 * u, on_limb(lo, np.array([-.02]), np.array([ang0]), .010 * u)[0] - .05 * u, on_limb(lo, np.array([-.02]), np.array([ang0]), .010 * u)[0] + .05 * u, .006 * u, 'lacquer', plate, None, 'lowerarm_l')
        for t in (.16, .5, .86): m.tube(on_limb(lo, np.full(25, t), np.linspace(0, TAU, 25), .0165 * u), .0032 * u, 5, 'leather', 'cord', w='lowerarm_l', closed=True)
    # hand guard over the back of the hand
    hb = lambda p, W_, N_: (W_[:, b.idx['hand_l']] > .55) & (N_ @ norm(np.cross(P['index_01_l'] - P['hand_l'], P['pinky_01_l'] - P['hand_l'])) * np.sign(np.cross(P['index_01_l'] - P['hand_l'], P['pinky_01_l'] - P['hand_l']) @ (P['hand_l'] - P['lowerarm_l'] + A(1, .8, 0))) > .15)
    m.skin_patch(b, hb, .007 * u, 'lacquer', plate, None, uv=8, thick=.003 * u, w='hand_l', rim=('steel', 'gold', None), subdiv=1)
    m.mirror(st)
def haidate(m, b, F, layer='seigaiha', cloth='cloth', plate='lacquer', lace='lace'):
    u = F.u; st = len(m.parts); P = b.P; hip, kn = P['thigh_l'], P['calf_l']; ax = kn - hip
    W = lambda p: _two(m, p, 'pelvis', 'thigh_l', smooth(.93 * u, .78 * u, p[:, 1]))
    def f(uu, v):
        th = -.55 + uu * 2.15; y = .90 - .40 * v; c = np.stack([np.interp(y * u, [kn[1], hip[1]], [kn[0], hip[0] * .92]), y * u, np.interp(y * u, [kn[1], hip[1]], [kn[2], hip[2]])], 1); r = (.116 + .040 * smooth(0, .55, v)) * u; return c + np.stack([np.sin(th) * r * .98, 0 * th, np.cos(th) * r * 1.08], 1)
    m.surf(lambda uu, v: f(uu, v * .50), 16, 8, layer, cloth, 'pattern', W, thick=.004 * u, uv=(1.6, 1.2), flip=True)
    m.lames(lambda uu, v: f(uu, .46 + .54 * v), 4, 18, 'thigh_l', plate, lace, width=.30 * u, lip=.005 * u, flip=True, trim='gold')
    m.mirror(st)
def suneate(m, b, F, plate='lacquer', cloth='cloth', layer='asanoha'):
    u = F.u; st = len(m.parts); P = b.P; lo = F.limb('calf_l', 'foot_l'); fw = A(.10, 0, 1); a0 = np.arctan2(fw @ lo['x'], fw @ lo['z'])
    m.surf(lambda uu, v: on_limb(lo, .02 + .90 * v, uu * TAU, (.009 + .002 * np.sin(v * 50 + uu * 11)) * u), 24, 12, layer, cloth, 'pattern', 'calf_l', closed=True, uv=(2, 1.8))
    for i in range(7):
        a = a0 + (i - 3) * .36; t0 = .06 + .035 * abs(i - 3)
        m.surf(lambda uu, v, a=a, t0=t0: on_limb(lo, t0 + (.90 - t0) * v, a + (uu - .5) * .27, (.013 + .005 * np.sin(uu * PI)) * u), 4, 8, 'lacquer', plate, None, 'calf_l', thick=.004 * u, uv=(.3, 1.6), rim=('steel', 'gold', None))
    for t in (.2, .72): m.tube(on_limb(lo, np.full(25, t), np.linspace(0, TAU, 25), .0205 * u), .004 * u, 5, 'plain', 'lace2', w='calf_l', closed=True, uv=40)
    k = lambda uu, v: on_limb(lo, .10 - .24 * v, a0 + (uu - .5) * 1.9 * (1 - .35 * v ** 2), (.022 + .016 * np.sin(v * PI * .8) + .004) * u)
    m.surf(k, 14, 8, 'asanoha', 'cloth2', 'pattern', {'calf_l': .75, 'thigh_l': .25}, thick=.007 * u, uv=(.9, .6), flip=True, rim=('leather', 'cord', None))
    m.mirror(st)

# --- helmets and masks ----------------------------------------------------------------------
class Helm:
    """The bowl of the helmet; other pieces are placed around it."""
    def __init__(self, b):
        u = b.u; V = b.V[b.body_ids]; E = b.J['joint-l-eye']; h = V[V[:, 1] > E[1] + .03 * u]; self.y0 = E[1] + .034 * u
        self.rx = np.abs(h[:, 0]).max() + .024 * u; z1, z0 = h[:, 2].max(), h[:, 2].min(); self.cz = (z1 + z0) / 2; self.rz = (z1 - z0) / 2 + .024 * u; self.h = V[:, 1].max() - self.y0 + .040 * u; self.u = u
    def at(self, th, t, off=0.0, ribs=0, amp=.0):
        """t: 0 at the rim, 1 at the crown."""
        a = t * PI / 2; c = np.cos(a) ** .82; s = np.sin(a) ** .92; rb = np.abs(((th / TAU * ribs) % 1) - .5) * 2 if ribs else 0; k = 1 + (off + amp * (rb ** 3 if ribs else 0) * np.clip(np.cos(a) * 1.6, 0, 1)) / self.rx
        return np.stack([np.sin(th) * self.rx * c * k, self.y0 + self.h * s * (1 + off / self.h), self.cz + np.cos(th) * self.rz * c * k], 1)
def kabuto(m, b, style='suji', shikoro=5, plate='lacquer', lace='lace', crest_=True, laced=True, flare=1.0):
    H = Helm(b); u = b.u; w = 'head'
    if style == 'jingasa':
        f = lambda uu, v: np.stack([np.sin(uu * TAU) * .215 * u * (1 - v) ** .92, H.y0 - .012 * u + .150 * u * v ** .85, H.cz + np.cos(uu * TAU) * .215 * u * (1 - v) ** .92], 1)
        m.surf(f, 40, 12, 'lacquer', plate, None, w, closed=True, uv=(6, 1.5), thick=.004 * u, rim=('steel', 'gold', None)); c = f(np.array([0.0]), np.array([.35]))[0]; crest(m, c + A(0, .004, .003) * u, A(0, .75, .65), A(0, 1, 0), .032 * u, 'crest', w); return H
    ribs = 32
    m.surf(lambda uu, v: H.at(uu * TAU, v, 0, ribs, .0042 * u), 160 if m.lod > .6 else 40, 14, 'lacquer', plate, None, w, closed=True, uv=(5, 1.4), flip=False)
    if style == 'hoshi' and m.lod > .6:
        for k in range(ribs):
            for t in np.linspace(.06, .74, 9): 
                th = (k + .5 + .5) / ribs * TAU; p, q = H.at(np.array([th]), np.array([t]), .001 * u)[0], H.at(np.array([th]), np.array([t]), .0075 * u)[0]; m.tube([p, q], np.array([.0028, .0008]) * u, 4, 'steel', 'gold', w=w, cap=False)
    for r_, t in ((.026, .90), (.019, .945), (.012, .985)): th = np.linspace(0, TAU, 25); c = H.at(np.zeros(1), np.ones(1), .003 * u)[0]; m.tube(np.stack([np.sin(th) * r_ * u, np.full(25, c[1] - (r_ - .010) * .22 * u), H.cz + np.cos(th) * r_ * u], 1), .0042 * u, 6, 'steel', 'gold', w=w, closed=True)
    m.tube(H.at(np.linspace(0, TAU, 49), np.full(49, .015), .004 * u), .0055 * u, 6, 'steel', 'gold', w=w, closed=True)
    # visor
    g = lambda uu, v: H.at((uu - .5) * 2.5, np.full_like(uu, .03), .002 * u) + np.stack([np.sin((uu - .5) * 2.5) * .030 * v, -.030 * v ** 1.3 * (1 - .25 * np.cos((uu - .5) * 2.5)), np.cos((uu - .5) * 2.5) * .056 * v], 1) * u
    m.surf(g, 30, 5, 'lacquer', plate, None, w, thick=.004 * u, uv=(3, .5), flip=True); m.tube(g(np.linspace(0, 1, 30), np.ones(30)), .0042 * u, 6, 'steel', 'gold', w=w)
    for a in (-.42, -.21, 0, .21, .42): 
        p = g(np.array([.5 + a * .8]), np.array([.35]))[0]; m.tube([p, p + A(0, .004, .002) * u], .0055 * u, 7, 'steel', 'gold', w=w)
    # neck guard
    a0 = 1.42; q = lambda uu, v: _shik(H, uu, v, a0, u, flare)
    m.lames(q, shikoro, 44, w, plate, lace, width=.62 * u, lip=.006 * u, laced=laced, trim='gold', flip=False, cord2=('lace2', 'last'))
    # turned back wings with a crest
    st = len(m.parts)
    def wing(uu, v):
        p0 = _shik(H, np.zeros_like(v), .02 + v * .30, a0, u, flare); d = norm(A(.62, .10, -.10)); return p0 + np.outer(np.sin(uu * 1.9) / 1.9 * .085 * u, A(.55, .12, .84)) + np.outer((1 - np.cos(uu * 1.9)) / 1.9 * .085 * u, A(.80, .05, -.60))
    m.surf(wing, 10, 6, 'asanoha', 'cloth2', 'pattern', w, thick=.005 * u, uv=(.5, .5), rim=('steel', 'gold', None), back=('lacquer', plate, None), out=(.4, .1, .9)); 
    c = wing(np.array([.62]), np.array([.5]))[0]; crest(m, c + A(.003, 0, .003) * u, A(.72, .1, .70), A(0, 1, 0), .020 * u, 'crest', w, 'tomoe', .003)
    m.mirror(st)
    # chin cord
    th = np.linspace(-1, 1, 21); V = b.V[b.body_ids]; E = b.J['joint-l-eye']; ch = V[(np.abs(V[:, 0]) < .01 * u) & (V[:, 1] < E[1] - .09 * u) & (V[:, 1] > E[1] - .13 * u)]; cz = ch[:, 2].max()
    m.tube(np.stack([np.sin(th * 1.45) * (.088 - .030 * (1 - np.abs(th))) * u, E[1] + (-.128 + .15 * np.abs(th) ** 1.7) * u, cz - .006 * u - (.115 * np.abs(th) ** 1.3) * u], 1), .0055 * u, 6, 'plain', 'lace2', w=w, uv=40)
    return H
def _shik(H, uu, v, a0, u, flare):
    th = a0 + uu * (TAU - 2 * a0); back = smooth(0, .5, 1 - np.abs(2 * uu - 1)); r = (.004 + (.052 + .045 * back) * v ** 1.05 * flare) * u; p = H.at(th, np.zeros_like(uu), 0); d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1)
    return p + d * r[:, None] + A(0, -1, 0) * ((.004 + (.128 + .020 * back) * v) * u)[:, None]
def maedate(m, b, kind='crescent', col='gold'):
    H = Helm(b); u = b.u; c = H.at(np.zeros(1), np.array([.10]), .016 * u)[0] + A(0, .012, .010) * u; w = 'head'; fr_ = lambda x, y, z=0: c + np.stack([np.asarray(x, float), np.asarray(y, float), np.zeros_like(np.asarray(x, float)) + z - np.asarray(y, float) * .18], 1) * u
    blade = lambda pts, r, fl=(1, .30), cc=col, lay='steel': m.tube(pts, np.asarray(r) * u, 8, lay, cc, w=w, up=A(0, 0, 1), flat=fl)
    if kind == 'crescent':
        t = np.linspace(-1, 1, 33); a = t * 2.05; R = .118; x = np.sin(a) * R * 1.08; y = .118 - np.cos(a) * R; y = y + .012 * t; blade(fr_(x, y), .0008 + .0165 * np.cos(t * PI / 2) ** .75, (.28, 1)); crest(m, fr_([0], [.03])[0] + A(0, 0, .006) * u, A(0, .1, 1), A(0, 1, 0), .021 * u, 'crest', w)
    if kind in ('kuwagata', 'antlers', 'horns'):
        for s in (1, -1):
            t = np.linspace(0, 1, 22)
            if kind == 'kuwagata': x = s * (.018 + .062 * t ** .7 + .050 * np.sin(t * PI) * .6); y = .008 + .215 * t ** 1.1; blade(fr_(x, y), np.interp(t, [0, .5, .8, .93, 1], [.009, .013, .021, .014, .001]), (.25, 1))
            if kind == 'horns': x = s * (.035 + .095 * np.sin(t * 1.9)); y = .02 + .20 * t ** 1.25; blade(fr_(x, y, -.03 + .02 * t), .0165 * (1 - t) ** .75 + .0006, (1, 1), 'horn', 'bone')
            if kind == 'antlers':
                x = s * (.040 + .15 * np.sin(t * 1.35)); y = .02 + .24 * t ** 1.15; p = fr_(x, y, -.03); blade(p, .0105 * (1 - .75 * t), (1, 1), 'horn', 'bone')
                for k, ln, dx in ((6, .075, -.25), (11, .085, .9), (16, .065, -.35)): q = p[k]; tt = np.linspace(0, 1, 8); blade(q + np.stack([s * dx * ln * tt, ln * tt ** .85, .25 * ln * tt], 1) * u, .0085 * (1 - .85 * tt) * (1 - k * .02), (1, 1), 'horn', 'bone')
        crest(m, fr_([0], [.022])[0] + A(0, 0, .008) * u, A(0, .1, 1), A(0, 1, 0), .026 * u, 'crest', w)
    if kind == 'sun':
        crest(m, fr_([0], [.075])[0], A(0, .18, 1), A(0, 1, 0), .062 * u, 'crest', w)
        for i in range(16): a = i * TAU / 16; t = np.linspace(0, 1, 4); blade(fr_(np.sin(a) * (.064 + .036 * t), .075 + np.cos(a) * (.064 + .036 * t)), .0085 * (1 - t) + .0008, (.3, 1))
def menpo(m, b, col='lacquer', whiskers='hair', fierce=1.0, teeth=True, nose=True, beard_=True):
    """The iron face: grown from the wearer's own face, then given wrinkles."""
    u = b.u; E = b.J['joint-l-eye']; V = b.V; hz = b.P['head'][2]; f = V[b.body_ids]; front = f[(np.abs(f[:, 0]) < .004 * u) & (f[:, 1] < E[1]) & (f[:, 1] > E[1] - .06 * u)]; tip = front[np.argmax(front[:, 2])]
    my = E[1] - .0745 * u
    def mask(p, W, _):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; top = E[1] - .021 * u - .010 * u * smooth(.02 * u, .06 * u, x) + (.017 * u * smooth(.017 * u, .006 * u, x) if nose else -.02 * u * smooth(.02 * u, .006 * u, x)); mouth = ((x / (.0245 * u)) ** 2 + ((y - my) / (.0075 * u)) ** 2) < 1
        return (y < top) & (y > E[1] - .135 * u) & (z > hz + .018 * u - .03 * u * smooth(E[1] - .06 * u, E[1] - .12 * u, y)) & ~mouth & (W[:, b.idx['head']] > .5)
    def disp(p):
        x, y = np.abs(p[:, 0]) / u, (p[:, 1] - E[1]) / u; d = np.hypot(x - .010, (y + .045) * .9); wr = np.sin(d * 420) * smooth(.014, .024, d) * smooth(.062, .040, d) * smooth(.006, .018, x)
        chk = np.exp(-(((x - .046) / .016) ** 2 + ((y + .044) / .013) ** 2)) * .0055; chin = np.exp(-((x / .017) ** 2 + ((y + .108) / .012) ** 2)) * .006; lip = np.exp(-(((np.hypot(x / .030, (y + .0745) / .0125)) - 1) / .22) ** 2) * .0035
        return (wr * .0019 * fierce + chk * fierce + chin + lip) * u
    r = m.skin_patch(b, mask, .0075 * u, 'lacquer', col, None, uv=9, thick=.003 * u, displace=disp, subdiv=2, w='head', rim=('steel', 'gold', None))
    zf = tip[2] + .001 * u
    m.surf(lambda uu, v: np.stack([(uu - .5) * .060 * u, my + (v - .5) * .034 * u, np.full(len(uu), zf - .022 * u) - np.abs(uu - .5) ** 2 * .08 * u], 1), 4, 2, 'plain', 'lacquer', None, 'head', ao=.03, out=(0, 0, 1))
    if teeth:
        for i in range(-4, 5):
            for up in (1, -1):
                ln = (.0075 + (.0065 if abs(i) == 3 else 0)) * u; p = A(i * .0050 * u, my + up * .0095 * u, zf - .0125 * u - abs(i) ** 2 * .00055 * u); m.tube([p, p - A(0, up, 0) * ln], np.array([.0026, .0012 if abs(i) == 3 else .0021]) * u, 5, 'steel', 'gold', w='head')
    rng = np.random.default_rng(5)
    if whiskers:
        for i in range(int(70 * max(m.lod, .25))):
            s = rng.choice([-1, 1]); q = rng.random(); x = .004 + .022 * q; p = A(s * x * u, E[1] - (.0585 + .004 * q) * u, 0); _, j = b.tree.query(A(p[0], p[1], zf)); p = b.V[b.body_ids][j] + A(0, 0, .010) * u; lock(m, p, norm(A(s * (.8 + rng.random() * .4), -.28 - rng.random() * .4, .32)), rng.uniform(.022, .045) * u, .0018 * u, .45, 'head', (0, 0, -.3), .7, 5, col=whiskers)
        if beard_:
            for i in range(int(50 * max(m.lod, .25))): f_ = rng.uniform(-1, 1); _, j = b.tree.query(A(f_ * .016 * u, E[1] - .112 * u, zf)); p = b.V[b.body_ids][j] + A(0, .002, .010) * u; lock(m, p, norm(A(f_ * .3, -1, .3)), rng.uniform(.04, .08) * u, .0022 * u, .2, 'head', (0, 0, -.2), .7, 5, col=whiskers)
    # throat guard
    N = b.P['neck']; g = lambda uu, v: np.stack([np.sin((uu - .5) * 2.7) * (.072 + .046 * v) * u, E[1] - (.112 + .085 * v) * u + .012 * u * np.cos((uu - .5) * 2.7) * 0, N[2] + .012 * u + np.cos((uu - .5) * 2.7) * (.070 + .050 * v) * u], 1)
    m.lames(g, 3, 20, {'neck': .6, 'head': .4}, 'lacquer', 'lace', width=.24 * u, lip=.0045 * u, flip=True)

# --- hats, hoods and robes ----------------------------------------------------------------------
def straw_hat(m, b, r=.27, h=.13, tilt=.10):
    H = Helm(b); u = b.u; R = rot([1, 0, 0], tilt); c = A(0, H.y0 + .010 * u, H.cz)
    f = lambda uu, v: c + (np.stack([np.sin(uu * TAU) * r * u * (1 - v), (h * (1 - (1 - v) ** 1.25) + .004 * np.sin(v * 70)) * u, np.cos(uu * TAU) * r * u * (1 - v)], 1)) @ R.T
    m.surf(f, 48, 20, 'straw', 'straw', 'cord', 'head', closed=True, uv=(9, 3), thick=.005 * u, back=('straw', 'straw', None)); m.tube(f(np.linspace(0, 1, 49), np.zeros(49)), .005 * u, 6, 'straw', 'cord', w='head', closed=True)
    E = b.J['joint-l-eye']; V = b.V[b.body_ids]; ch = V[(np.abs(V[:, 0]) < .01 * u) & (V[:, 1] < E[1] - .09 * u) & (V[:, 1] > E[1] - .13 * u)][:, 2].max(); th = np.linspace(-1, 1, 19)
    m.tube(np.stack([np.sin(th * 1.45) * (.082 - .028 * (1 - np.abs(th))) * u, E[1] + (-.124 + .155 * np.abs(th) ** 1.7) * u, ch - .004 * u - (.105 * np.abs(th) ** 1.3) * u], 1), .0035 * u, 5, 'plain', 'cloth2', w='head', uv=40)
def headband(m, b, col='cloth2', tails=True):
    H = Helm(b); u = b.u; E = b.J['joint-l-eye']; V = b.V[b.body_ids]; th = np.linspace(0, TAU, 41); y = E[1] + .046 * u; s = V[np.abs(V[:, 1] - y) < .012 * u]; cc = A(0, y, s[:, 2].mean()); pts = []
    for a in th: d = A(np.sin(a), 0, np.cos(a)); pts.append(cc + d * (((s - cc) @ d).max() + .0095 * u) + A(0, -.010 * np.cos(a + PI) * 0 + .004 * np.cos(a), 0) * u)
    m.ribbon(np.array(pts), .026 * u, A(0, 1, 0), 'plain', col, None, 'head', .003 * u, 14)
    if tails:
        for s_ in (-1, 1): t = np.linspace(0, 1, 9)[:, None]; o = pts[20]; m.ribbon(o + A(s_ * .05, -.10, -.20) * u * t + A(0, -.06, 0) * u * t ** 2, .022 * u, A(.3, 1, 0), 'plain', col, None, lambda p, o=o: _two(m, p, 'hair_1', 'hair_2', np.clip((o[2] - p[:, 2]) / (.20 * u), 0, 1)), .002 * u, 14)
def ninja_hood(m, b, col='cloth'):
    u = b.u; E = b.J['joint-l-eye']; hz = b.P['head'][2]
    slit = lambda p: (np.abs(p[:, 1] - E[1] - .004 * u) < (.0215 - .006 * smooth(.03 * u, .065 * u, np.abs(p[:, 0]))) * u) & (p[:, 2] > hz + .025 * u)
    m.skin_patch(b, lambda p, W, _: (p[:, 1] > b.P['neck'][1] - .055 * u) & ~slit(p) & (np.hypot(p[:, 0], p[:, 2] - .0) < .16 * u) & ((W[:, b.idx['head']] + W[:, b.idx['neck']]) > .12), lambda p: (.010 + .004 * smooth(.03 * u, .09 * u, E[1] - p[:, 1])) * u, 'hemp', col, 'cloth2', uv=10, thick=.004 * u, subdiv=1, w=None, displace=lambda p: (.0022 * np.sin(p[:, 1] / u * 150 + np.arctan2(p[:, 0], p[:, 2] - hz) * 5) + .0015 * np.sin(p[:, 1] / u * 260 - p[:, 0] / u * 60)) * u)
    for k in range(3):  # scarf coils
        t = np.linspace(0, TAU, 41); r = (.078 + .007 * k) * u; m.tube(np.stack([np.sin(t) * r * 1.02, b.P['neck'][1] + (.020 - .020 * k + .006 * np.sin(t * 2 + k)) * u, b.P['neck'][2] - .004 * u + np.cos(t) * r * 1.04], 1), .0175 * u, 8, 'hemp', col, 'cloth2', w={'neck': .5, 'spine_03': .5}, closed=True, uv=10, flat=(1.0, .8))
    for s in (-1, 1): t = np.linspace(0, 1, 14)[:, None]; o = b.P['back_1'] + A(s * .02, .02, 0) * u; m.ribbon(o + A(s * .06, -.52, -.10) * u * t, .075 * u, A(1, 0, .2 * s), 'hemp', col, 'cloth2', lambda p, o=o: _three(m, p, np.clip((o[1] - p[:, 1]) / (.55 * u), 0, 1)), .003 * u, 10)
def _three(m, p, t):
    W = np.zeros((len(p), len(m.bones))); a = np.clip(1 - t * 2, 0, 1); c = np.clip(t * 2 - 1, 0, 1); W[:, m.idx['back_1']] = a; W[:, m.idx['back_3']] = c; W[:, m.idx['back_2']] = 1 - a - c; return W
def cape(m, b, F, layer='karakusa', col='cloth2', pat='pattern', length=.95, wide=.30, over=.045):
    """Surcoat or cloak on the back bones."""
    u = b.u; o = b.P['back_1']
    def f(uu, v):
        a = (uu - .5) * 2; y = (1.47 - length * v) * u; th = PI - a * 1.25; base = F.torso(np.full(len(uu), max(F.y0, 1.0 * u)) * 0 + np.clip(y, 1.02 * u, 1.44 * u), th, (over + .012) * u); fl = v ** 1.3; p = base.copy(); p[:, 1] = y - np.abs(a) ** 3 * .02 * u; p[:, 0] = p[:, 0] * (1 + .5 * fl); p[:, 2] -= (.10 * fl + .016 * np.sin(a * 9 + v * 2) * fl) * u; return p
    m.surf(f, 36, 22, layer, col, pat, lambda p: _three(m, p, np.clip((1.47 * u - p[:, 1]) / (length * u), 0, 1)), thick=.004 * u, uv=(2.2, 3), back=('plain', 'lace2', None), rim=('plain', 'gold', None), flip=False)
def kataginu(m, b, F, layer='plain', col='cloth2', pat='pattern'):
    """Stiff winged shoulders of court dress."""
    u = b.u; st = len(m.parts)
    def f(uu, v):
        k = uu; y = np.interp(v, [0, .5, 1], [1.045, 1.36, 1.492]) * u; front = F.torso(np.clip(y, 0, 1.44 * u), np.full(len(y), .50 + .0), .034 * u); inner = front.copy(); inner[:, 0] = np.interp(v, [0, .5, 1], [.035, .085, .082]) * u; inner[:, 1] = y; inner[:, 2] = np.interp(v, [0, .6, 1], [front[:, 2].max() - .0 * u, front[:, 2].max() - .012 * u, .010 * u]); outer = inner.copy(); outer[:, 0] = np.interp(v, [0, .45, .8, 1], [.10, .19, .335, .345]) * u; outer[:, 2] = inner[:, 2] - np.interp(v, [0, 1], [.05, .01]) * u; outer[:, 1] = y + np.interp(v, [0, .8, 1], [0, .0, .0]) * u; return inner * (1 - k[:, None]) + outer * k[:, None] + np.stack([0 * k, 0 * k, .012 * np.sin(k * PI) * u], 1)
    m.surf(f, 10, 16, layer, col, pat, 'spine_03', thick=.004 * u, uv=(1, 2), flip=False)
    def g(uu, v): p = f(uu, v); z = p[:, 2]; p[:, 2] = np.interp(v, [0, .6, 1], [-.105, -.120, .010]) * u - .01 * u * np.sin(uu * PI); return p
    m.surf(g, 10, 16, layer, col, pat, 'spine_03', thick=.004 * u, uv=(1, 2), flip=True)
    m.mirror(st)
def robe(m, b, F, layer='karakusa', col='cloth', pat='pattern', train=False):
    """Long court robe from the hips to the floor."""
    u = b.u
    def f(uu, v):
        th = uu * TAU; y = (1.06 - 1.04 * v) * u; base = F.torso(np.clip(y, .86 * u, None), th, .024 * u); d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); r = (.17 * v ** 1.2 + .020 * np.sin(th * 9 + 1) * v + .012 * np.sin(th * 17) * v) * u; r = r + (.55 * u * v ** 4 * np.clip(-np.cos(th), 0, 1) ** 2 if train else 0); p = base + d * r[:, None]; p[:, 1] = y; return p
    def W(p):
        t = smooth(.95 * u, .5 * u, p[:, 1]) * .5; w = np.zeros((len(p), len(m.bones))); s = smooth(-.08 * u, .08 * u, p[:, 0]); k = smooth(.6 * u, .35 * u, p[:, 1]); w[:, m.idx['pelvis']] = 1 - t
        for b1, f_ in (('l', s), ('r', 1 - s)): w[:, m.idx[f'thigh_{b1}']] += t * f_ * (1 - k); w[:, m.idx[f'calf_{b1}']] += t * f_ * k
        return w
    m.surf(f, 90, 26, layer, col, pat, W, closed=True, uv=(6, 5), thick=.004 * u, flip=True, rim=('plain', 'cloth2', None))
def court_hat(m, b, tail=True, tall=.11):
    H = Helm(b); u = b.u; c = A(0, H.y0 + .032 * u, H.cz - .012 * u)
    m.surf(lambda uu, v: c + np.stack([np.sin(uu * TAU) * H.rx * .86 * np.interp(v, [0, .7, .9, 1], [1, .96, .85, 0]), np.interp(v, [0, .7, .9, 1], [0, .055, .072, .076]) * u, np.cos(uu * TAU) * H.rz * .86 * np.interp(v, [0, .7, .9, 1], [1, .97, .85, 0])], 1), 32, 8, 'lacquer', 'lacquer', None, 'head', closed=True, uv=(4, 1))
    m.surf(lambda uu, v: c + np.stack([np.sin(uu * TAU) * .036 * u * np.interp(v, [0, .9, 1], [1, .92, 0]), (.045 + tall * v) * u, -.055 * u + np.cos(uu * TAU) * .030 * u * np.interp(v, [0, .9, 1], [1, .92, 0])], 1), 20, 6, 'lacquer', 'lacquer', None, 'head', closed=True, uv=(2, 1))
    m.tube(np.stack([np.linspace(-.115, .115, 14) * u, np.full(14, c[1] + .062 * u), np.full(14, c[2] - .052 * u)], 1), .0035 * u, 6, 'steel', 'gold', w='head')
    if tail: t = np.linspace(0, 1, 14)[:, None]; o = c + A(0, .12, -.075) * u; m.ribbon(o + A(0, .24, -.10) * u * np.sin(t * PI * .72) + A(0, -.20, -.20) * u * t ** 2.2, .062 * u, A(1, 0, 0), 'asanoha', 'lacquer', 'cloth2', lambda p, o=o: _two(m, p, 'hair_1', 'hair_2', np.clip((o[2] - p[:, 2]) / (.24 * u), 0, 1)), .002 * u, 9)
def eboshi(m, b):
    H = Helm(b); u = b.u; c = A(0, H.y0 + .026 * u, H.cz - .010 * u)
    m.surf(lambda uu, v: c + np.stack([np.sin(uu * TAU) * H.rx * .87 * (1 - v ** 2.6 * .97), (.185 * v) * u, np.cos(uu * TAU) * H.rz * .87 * (1 - v ** 2.2 * .72) - .085 * v ** 2 * u], 1) + np.stack([0 * v, 0 * v, .004 * np.sin(v * 26) * u], 1), 36, 14, 'lacquer', 'lacquer', None, 'head', closed=True, uv=(4, 2)); m.tube(c + np.stack([np.sin(np.linspace(0, TAU, 33)) * H.rx * .885, 0 * np.linspace(0, 1, 33) + .004, np.cos(np.linspace(0, TAU, 33)) * H.rz * .885], 1), .004 * u, 6, 'plain', 'gold', w='head', closed=True)
def banner(m, b, F, h=1.05):
    """Sashimono: the clan flag worn on the back."""
    u = b.u; o = F.torso([1.12 * u], [PI], .055 * u)[0]; t = np.linspace(0, 1, 6)[:, None]; m.tube(o + A(0, h + .45, -.06) * u * t, .007 * u, 7, 'wood', 'straw', w='spine_03')
    tp = o + A(0, h + .43, -.06) * u; m.tube([tp, tp + A(.33, .0, 0) * u], .005 * u, 6, 'wood', 'straw', w='spine_03')
    m.surf(lambda uu, v: tp + np.stack([.02 + uu * .30, -v * .95, .02 * np.sin(v * 7 + uu * 3)], 1) * u, 8, 20, 'plain', 'lace', None, 'spine_03', thick=.002 * u, uv=(1.5, 5), out=(0, 0, -1))
    crest(m, tp + A(.17, -.22, .018) * u, A(0, 0, 1), A(0, 1, 0), .10 * u, 'crest', 'spine_03', depth=.002); crest(m, tp + A(.17, -.22, -.018) * u, A(0, 0, -1), A(0, 1, 0), .10 * u, 'crest', 'spine_03', depth=.002)
def wraps(m, b, F, col='cloth2', arms=True, legs=True):
    u = b.u; st = len(m.parts)
    for a, e, on, t0, t1 in (('lowerarm_l', 'hand_l', arms, .15, 1.02), ('calf_l', 'foot_l', legs, .12, .98)):
        if on: L_ = F.limb(a, e); m.surf(lambda uu, v: on_limb(L_, t0 + (t1 - t0) * v, uu * TAU, (.0055 + .0022 * (((v * 11 + uu) % 1))) * u), 22, 34, 'hemp', col, 'cord', lambda p: b.weights(p, sigma=.04), closed=True, uv=(1, 2))
    m.mirror(st)
def loincloth(m, b, F, layer='tiger', col='skin2', pat='lacquer', length=.42):
    u = b.u; rng = np.random.default_rng(2); jag = rng.random(64)
    def f(uu, v): th = uu * TAU; e = length * (.72 + .28 * np.interp((uu * 64) % 64, np.arange(64), jag)) * (.80 + .20 * np.abs(np.sin(th))); y = (1.02 - e * v) * u; p = F.torso(np.clip(y, .84 * u, None), th, .022 * u); d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); p = p + d * ((.07 * v ** 1.3 + .010 * np.sin(th * 8) * v) * u)[:, None]; p[:, 1] = y; return p
    def W(p): t = smooth(.98 * u, .62 * u, p[:, 1]) * .8; w = np.zeros((len(p), len(m.bones))); s = smooth(-.07 * u, .07 * u, p[:, 0]); w[:, m.idx['pelvis']] = 1 - t; w[:, m.idx['thigh_l']] = t * s; w[:, m.idx['thigh_r']] = t * (1 - s); return w
    m.surf(f, 64, 14, layer, col, pat, W, closed=True, uv=(3, 1.2), thick=.008 * u, flip=True)
    m.tube(F.torso(np.full(49, 1.02 * u), np.linspace(0, TAU, 49), .032 * u), .020 * u, 8, 'plain', 'cord', w='pelvis', closed=True, uv=12)
def beads(m, b, F, r=.014, col='horn', y=1.33, n=30):
    u = b.u
    for i in range(n): a = i / n * TAU; k = (1 - np.cos(a)) / 2; yy = (y + .17 * k - .0) * u; p = F.torso([min(yy, F.y1)], [a], (r * .9 + (.012 if r < .02 else 0)) * u)[0]; p[0] *= 1 - .30 * k; p[1] = yy; m.sdf(lambda q, p=p: np.linalg.norm(q - p, axis=1) - r * u, p - r * 1.3 * u, p + r * 1.3 * u, r * .5 * u, 'lacquer', col, None, 'spine_03')
