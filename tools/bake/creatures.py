"""Demons, spirits and dragons. Those with two arms and two legs share the
human skeleton; the spider and the dragons bring their own."""
import numpy as np
from forge import *
from body import Body
import wardrobe as w, skinpaint as sp
from wardrobe import A, PI, TAU, lock
import cast

# --- distance functions ---------------------------------------------------------------
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ball(p, c, r): return np.linalg.norm(p - np.asarray(c), axis=1) - r
def egg(p, c, r):
    r = np.asarray(r, float); q = (p - np.asarray(c)) / r; k = np.linalg.norm(q, axis=1); g = np.linalg.norm(q / r, axis=1); return k * (k - 1) / np.maximum(g, 1e-9)
def cone(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
def path(p, pts, rs, k=.02):
    d = np.full(len(p), 9.0)
    for i in range(len(pts) - 1): d = smin(d, cone(p, pts[i], pts[i + 1], rs[i], rs[i + 1]), k) if i else cone(p, pts[0], pts[1], rs[0], rs[1])
    return d
def both(f): return lambda p: f(np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1))
def horn(m, pts, r, bone, col='horn', lay='bone', sides=9, n=18, flat=None, uv=6, ridges=0):
    pts = np.asarray(pts, float); t = np.linspace(0, 1, n); k = np.linspace(0, 1, len(pts)); q = np.stack([w.gaussian_filter1d(np.interp(np.linspace(0, 1, 60), k, pts[:, i]), 5, mode='nearest')[np.round(t * 59).astype(int)] for i in range(3)], 1); q[0] = pts[0]
    m.tube(q, r * (1 - t ** 1.25 * .97) * (1 + .06 * ridges * np.sin(t * 60)), sides, lay, col, w=bone, uv=uv, flat=flat)

# --- the oni -----------------------------------------------------------------------------
def _demon(mix, face, warp, height=1.74): b = Body({**mix, **face}, height=height, pre=warp); b.meta = {}; return b
def oni(m_only=None):
    def warp(V):
        V = V.copy(); y = V[:, 1] / 1.74; k = smooth(.60, .80, y) * smooth(.93, .86, y); V[:, 0] *= 1 + .16 * k; V[:, 2] = V[:, 2] * (1 + .14 * k) + .035 * smooth(.62, .92, y); return V
    b = _demon(cast.build(1.0, .30, .1), {'nose/nose-scale-horiz-incr': 1.0, 'chin/chin-width-incr': 1.0, 'chin/chin-prominent-incr': .8, 'nose/nose-hump-incr': .6, 'browDownLeft': 1, 'browDownRight': 1, 'noseSneerLeft': .9, 'noseSneerRight': .9, 'cheek/l-cheek-bones-incr': 1, 'cheek/r-cheek-bones-incr': 1, 'mouthUpperUpLeft': .5, 'mouthUpperUpRight': .5, 'jawOpen': .16, 'mouthStretchLeft': .4, 'mouthStretchRight': .4}, warp)
    def make(m):
        u = b.u; F = w.Fit(b); E = b.J['joint-l-eye']; hd = b.P['head']; w.skin(m, b, 'all', morph=m.lod > .5); w.hair(m, b, 'mane', 9)
        for s in (1, -1):
            o = A(s * .046, E[1] + .072, E[2] + .004); horn(m, [o, o + A(s * .028, .055, .030), o + A(s * .050, .125, .020), o + A(s * .040, .205, -.030)], .0185, 'head', ridges=1, n=26)
            c = A(s * .022, E[1] - .084, E[2] + .030); horn(m, [c + A(0, -.004, -.012), c + A(s * .006, .016, .006), c + A(s * .012, .046, .004)], .0068, 'head', n=10)  # tusks from below
            horn(m, [A(s * .013, E[1] - .068, E[2] + .027), A(s * .014, E[1] - .088, E[2] + .031)], .0042, 'head', n=6)
            for i in range(int(34 * max(m.lod, .4))):  # flaming brows
                r = np.random.default_rng(i); f = r.random(); q = A(s * (.012 + .048 * f), E[1] + .024 + .010 * f, E[2] + .035 - .03 * f); _, j = b.tree.query(q); lock(m, b.V[b.body_ids][j], norm(A(s * (.6 + f), .7, .4)), r.uniform(.025, .05), .0022, -.3, 'head')
        w.loincloth(m, b, F); w.beads(m, b, F, r=.021, col='horn', y=1.28, n=22)
        for a, e, t in (('lowerarm_l', 'hand_l', .82), ('lowerarm_l', 'hand_l', .70), ('calf_l', 'foot_l', .86), ('upperarm_l', 'lowerarm_l', .42)):
            st = len(m.parts); L_ = F.limb(a, e); th = np.linspace(0, TAU, 33); m.tube(w.on_limb(L_, np.full(33, t), th, .008), .012, 8, 'steel', 'gold', w=a, closed=True, flat=(.7, 1.5)); 
            if m.lod > .4:
                for k in range(12): p = w.on_limb(L_, np.array([t]), np.array([k * TAU / 12]), .014)[0]; q = w.on_limb(L_, np.array([t]), np.array([k * TAU / 12]), .036)[0]; m.tube([p, q], np.array([.006, .001]), 5, 'steel', 'steel', w=a, cap=False)
            m.mirror(st)
        _claws(m, b)
    def paint(c, d):
        x, y, z, n1, n2, n3, mix, mul, hx, g, face = (d[k] for k in ('x', 'y', 'z', 'n1', 'n2', 'n3', 'mix', 'mul', 'hx', 'g', 'face')); mul([.72, .66, .66], np.clip(n1, 0, 2) * .5); mul([1.25, 1.1, 1.0], np.clip(-n2, 0, 2) * .22); mul([.55, .45, .45], np.clip(n3 - .9, 0, 1) * .6)
        mul([.35, .30, .30], (g(.031, .010, .022, .012) * face)); mul([.40, .32, .32], g(0, -.075, .034, .010) * face * .8); P = d['P']; mul([.55, .45, .45], smooth(.35, .05, P[..., 1]) * .6); mul([.6, .5, .5], smooth(.62, .80, np.abs(P[..., 0])) * .6)
    return b, make, lambda: sp.paint(b, 'skin_oni', 2048, tone='#93301f', creature=paint, age=1.0, seed=31)
def _claws(m, b, r=.0052, ln=.030):
    for s in 'lr':
        for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            a, c = b.P[f'{f}_02_{s}'], b.P[f'{f}_03_{s}']; d = norm(c - a); V = b.V[b.body_ids]; near = V[np.linalg.norm(V - c, axis=1) < .05]; tip = c + d * ((near - c) @ d)[np.linalg.norm(np.cross(near - c, d), axis=1) < .012].max(); horn(m, [tip - d * .010, tip + d * ln * .5 + A(0, -.002, 0), tip + d * ln + A(0, -.010, 0)], r, f'{f}_03_{s}', n=6, sides=6)

# --- the kappa: river imp with shell, beak and a dish of water on its head ------------------------
def kappa():
    def warp(V): V = V.copy(); y = V[:, 1] / 1.74; h = smooth(.83, .90, y); V[:, 2] += .05 * smooth(.60, .90, y); c = V[y > .9].mean(0); V = c + (V - c) * (1 + .26 * h[:, None]); V[:, 0] *= 1 + .05 * smooth(.55, .4, y); return V
    b = _demon(cast.build(.55, -.55, .3), {'browDownLeft': .8, 'browDownRight': .8, 'eyeWideLeft': .6, 'eyeWideRight': .6}, warp)
    def make(m):
        F = w.Fit(b); E = b.J['joint-l-eye']; w.skin(m, b, 'all', morph=m.lod > .5); top = b.V[b.body_ids][:, 1].max(); hz = b.P['head'][2]; W = {'spine_03': .5, 'spine_02': .5}
        c0 = F.torso([1.18], [PI], .0)[0]; c0[0] = 0  # shell
        def shell(uu, v): th = uu * TAU; r = np.sin(np.clip(v * 1.08, 0, 1) * PI / 2) ** .8; return c0 + np.stack([np.sin(th) * .235 * r, np.cos(th) * .33 * r - .02, .03 - .19 * np.cos(np.clip(v, 0, 1) * PI / 2) ** .7 + .010 * np.cos(v * 22) * (1 - v)], 1)
        m.surf(shell, 60, 22, 'scales', 'lacquer', 'skin2', W, closed=True, uv=(5, 2), out=(0, .1, -1))
        th = np.linspace(0, TAU, 49); m.tube(shell(th / TAU, np.full(49, .985)), .024, 9, 'bone', 'skin2', 'lacquer', w=W, closed=True, uv=8)
        for k in range(3): m.tube(np.stack([np.linspace(-.17, .17, 9) * 1.2, np.full(9, c0[1] + .14 - k * .15), c0[2] - .02 - .135 * np.cos(np.linspace(-1, 1, 9) * 1.45) ** .7], 1), .010, 7, 'bone', 'skin2', 'lacquer', w=W, uv=8)
        m.surf(lambda uu, v: F.torso(1.38 - .40 * v, (uu - .5) * 1.7 * np.sin(np.clip(v * .9 + .1, 0, 1) * PI) ** .4, .012 + .004 * np.sin(v * PI * 6) ** 2), 22, 24, 'bone', 'horn', 'skin2', lambda p: b.weights(p, sigma=.12, only=('spine_01', 'spine_02', 'spine_03')), uv=(1.2, 2), thick=.006)
        # beak
        ctr = A(0, E[1] - .070, E[2] + .010); up = both(lambda p: smin(smin(egg(p, ctr + A(0, .012, .02), (.050, .030, .062)), cone(p, ctr + A(0, .014, .050), ctr + A(0, -.004, .098), .022, .007), .02), cone(p, ctr + A(0, .035, .035), ctr + A(0, .018, .085), .010, .006), .015)); lo = both(lambda p: smin(egg(p, ctr + A(0, -.016, .016), (.043, .018, .055)), cone(p, ctr + A(0, -.014, .045), ctr + A(0, -.014, .080), .016, .006), .02))
        m.sdf(lambda p: smax(up(p), (ctr[1] - .002) - p[:, 1], .004), ctr - .11, ctr + .13, .0045, 'bone', 'horn', 'skin2', 'head', uv=9, keep=.5); m.sdf(lambda p: smax(lo(p), p[:, 1] - (ctr[1] - .006), .004), ctr - .11, ctr + .13, .0045, 'bone', 'horn', 'skin2', 'jaw', uv=9, keep=.5)
        y0 = top - .012; r = .082  # dish and fringe
        m.surf(lambda uu, v: np.stack([np.sin(uu * TAU) * r * v, y0 + .024 * v ** 3, hz + .006 + np.cos(uu * TAU) * r * 1.08 * v], 1), 32, 8, 'bone', 'horn', 'skin2', 'head', closed=True, out=(0, 1, 0), uv=(3, 1), thick=.008); m.surf(lambda uu, v: np.stack([np.sin(uu * TAU) * r * .86 * v, np.full(len(v), y0 + .014), hz + .006 + np.cos(uu * TAU) * r * .93 * v], 1), 24, 2, 'lacquer', 'steel', None, 'head', closed=True, out=(0, 1, 0))
        rng = np.random.default_rng(4)
        for i in range(int(120 * max(m.lod, .3))): a = rng.uniform(.5, TAU - .5) if i % 5 else rng.uniform(-.6, .6); o = A(np.sin(a) * r, y0 + .016, hz + .006 + np.cos(a) * r * 1.08); lock(m, o, norm(A(np.sin(a), .10, np.cos(a))), rng.uniform(.06, .12) * (1 if i % 5 else .6), .0055, 1.5, 'head', A(np.sin(a), 0, np.cos(a)) * -.2)
        _claws(m, b, .0048, .034)
        for s in (1, -1):  # belt of river weed
            for i in range(9): a = s * (.2 + i * .33); p = F.torso([1.0], [a], .02)[0]; m.ribbon(np.stack([p + A(np.sin(a) * .03 * t, -.25 * t * (1 - .3 * (i % 2)), np.cos(a) * .03 * t) for t in np.linspace(0, 1, 7)]), .030 * np.linspace(1, .3, 7), A(np.cos(a), 0, -np.sin(a)), 'feather', 'cloth', 'skin', 'pelvis')
    def paint(c, d):
        n1, n2, n3, mul, mix, hx, y, N, P = (d[k] for k in ('n1', 'n2', 'n3', 'mul', 'mix', 'hx', 'y', 'N', 'P')); mix(hx('#a7a862'), smooth(.1, .9, N[..., 2]) * (P[..., 1] < 1.45) * .5); sp_ = smooth(.5, 1.1, n2); mix(hx('#20361c'), sp_ * .7 * smooth(.6, -.2, N[..., 2])); mul([1.3, 1.25, .8], np.clip(n3 - .8, 0, 1) * .5); mul([.6, .7, .6], np.clip(n1, 0, 1) * .5); mix(hx('#c8b548'), d['g'](.031, .004, .020, .014) * d['face'] * .6)
    return b, make, lambda: sp.paint(b, 'skin_kappa', 2048, tone='#557a38', creature=paint, age=.8, seed=41)

# --- the tengu: red mountain spirit, long nose, crow wings ------------------------------------------
def tengu():
    b = _demon(cast.build(.85, 0, .55), {'browDownLeft': 1, 'browDownRight': 1, 'noseSneerLeft': .5, 'noseSneerRight': .5, 'mouthFrownLeft': .8, 'mouthFrownRight': .8, 'cheek/l-cheek-bones-incr': .8, 'cheek/r-cheek-bones-incr': .8}, None)
    b.V = b.V.copy(); E = b.J['joint-l-eye']; V = b.V; f = V[b.body_ids]; fr = f[(np.abs(f[:, 0]) < .005) & (f[:, 1] < E[1] - .01) & (f[:, 1] > E[1] - .055)]; tip = fr[np.argmax(fr[:, 2])]; d = V - tip; k = np.exp(-(d[:, 0] / .017) ** 2 - ((d[:, 1] - .003) / .017) ** 2) * smooth(-.030, .0, d[:, 2]); V[:, 2] += k * .125; V[:, 1] += k * .018; b.N = b._normals()
    def make(m):
        w.skin(m, b, 'head', morph=m.lod > .5); w.skin(m, b, 'hands'); w.hair(m, b, 'mane', 19); w.beard(m, b, 'long', 15); w.beard(m, b, 'full', 16); H = w.Helm(b)
        for s in (1, -1):
            for i in range(int(50 * max(m.lod, .4))): r = np.random.default_rng(i); g = r.random(); q = A(s * (.010 + .050 * g), E[1] + .026 + .010 * g, E[2] + .03); _, j = b.tree.query(q); lock(m, b.V[b.body_ids][j], norm(A(s * (.5 + g), .5, .5)), r.uniform(.03, .06), .0024, .0, 'head')
        c = A(0, H.y0 + .030, H.cz + H.rz * .92); m.surf(lambda uu, v: c + np.stack([np.sin(uu * TAU) * .036 * np.interp(v, [0, .8, 1], [1, .9, 0]), np.cos(uu * TAU) * .036 * np.interp(v, [0, .8, 1], [1, .9, 0]), .050 * np.minimum(v / .8, 1) - .01], 1), 12, 6, 'lacquer', 'lacquer', None, 'head', closed=True, out=(0, 0, 1)); w.headband(m, b, 'lacquer', False)
        _claws(m, b)
    def paint(c, d): g, face, mul, n1, n2 = (d[k] for k in ('g', 'face', 'mul', 'n1', 'n2')); mul([.6, .5, .5], np.clip(n1, 0, 1) * .4); mul([1.2, .95, .9], np.clip(n2, 0, 2) * .2); mul([.4, .3, .3], g(.031, .010, .022, .010) * face); mul([.5, .3, .3], g(0, -.075, .03, .006) * face)
    return b, make, lambda: sp.paint(b, 'skin_tengu', 2048, tone='#b02a1c', creature=paint, age=1.0, seed=51)
def wings(m, b, F):
    """Two crow wings with three rows of feathers; bones back_2 (left) and back_3 (right)."""
    st = len(m.parts); o = b.P['back_1'] + A(.05, -.05, 0); el = o + A(.42, .30, -.22); ti = el + A(.55, -.12, -.10); arm = [o, el, ti]; W = 'back_2'
    m.sdf(lambda p: path(p, arm, [.034, .026, .010], .03), np.min(arm, 0) - .06, np.max(arm, 0) + .06, .014, 'feather', 'skin2', 'lacquer', W, uv=5)
    for row, (n, ln, wd, dz) in enumerate(((17, .72, .070, 0), (15, .42, .062, .014), (13, .22, .056, .026))):
        for i in range(n):
            t = i / (n - 1); p = o + (el - o) * min(t * 2, 1) + (ti - el) * max(t * 2 - 1, 0); a = np.interp(t, [0, .5, 1], [-.05, .15, 1.15]); d = norm(A(np.sin(a), -np.cos(a), -.10 - .1 * t)); L_ = ln * np.interp(t, [0, .5, .85, 1], [.55, .85, 1.05, .9]); q = np.linspace(0, 1, 9)[:, None]
            m.ribbon(p + A(0, 0, dz - .003 * i) + d * L_ * q + A(0, 0, -.06) * q ** 2 * L_, wd * np.array([.4, .8, .95, 1, 1, .95, .85, .6, .12]), norm(np.cross(d, A(0, .1, 1))), 'feather', 'skin2', 'lacquer', W, .002, 9)
    k = len(m.parts); m.mirror(st); i2, i3 = m.idx['back_2'], m.idx['back_3']
    for p in m.parts[k:]: p['w'][:, [i2, i3]] = p['w'][:, [i3, i2]]

# --- the gashadokuro: a giant made of the bones of the fallen -----------------------------------------
def gashadokuro():
    b, F = cast.std()
    def make(m):
        P = b.P; u = 1.0; bone = lambda f, lo, hi, W, cell=.007, keep=.55: m.sdf(lambda p: f(p) + .0012 * np.sin(p[:, 0] * 140) * np.sin(p[:, 1] * 120 + 1) * np.sin(p[:, 2] * 130), lo, hi, cell, 'bone', 'horn', 'skin2', W, uv=4, keep=keep)
        st = len(m.parts)
        def limb(a, c, r, W, ends=(1.9, 1.7), sub=None):
            a, c = np.asarray(a), np.asarray(c); d = norm(c - a); s = norm(np.cross(d, A(0, 0, 1))); f = lambda p: np.minimum.reduce([smin(smin(cone(p, a, c, r, r * .85), ball(p, a + s * r * .7, r * ends[0] * .8), r * 1.4), smin(ball(p, a - s * r * .7, r * ends[0] * .75), smin(ball(p, c + s * r * .75, r * ends[1] * .75), ball(p, c - s * r * .75, r * ends[1] * .75), r), r * 1.4), r * 1.4)])
            bone(f, np.minimum(a, c) - r * 3, np.maximum(a, c) + r * 3, W, max(.0055, r * .38))
        limb(P['upperarm_l'], P['lowerarm_l'] + A(0, .012, 0), .017, 'upperarm_l'); d = P['hand_l'] - P['lowerarm_l']; sd = norm(np.cross(d, A(0, 0, 1))) * .014
        limb(P['lowerarm_l'] + sd, P['hand_l'] + sd * .8 - d * .06, .0105, 'lowerarm_l'); limb(P['lowerarm_l'] - sd, P['hand_l'] - sd * .8 - d * .06, .009, 'lowerarm_l'); limb(P['clavicle_l'] + A(.0, .0, .02), P['upperarm_l'] + A(-.015, .03, .01), .010, 'clavicle_l')
        limb(P['thigh_l'], P['calf_l'] + A(0, .018, 0), .024, 'thigh_l'); limb(P['calf_l'] + A(-.012, -.018, 0), P['foot_l'] + A(-.012, .02, 0), .018, 'calf_l'); limb(P['calf_l'] + A(.030, -.03, -.008), P['foot_l'] + A(.026, .02, 0), .008, 'calf_l'); kn = P['calf_l'] + A(0, .01, .040); bone(lambda p: egg(p, kn, (.026, .030, .014)), kn - .04, kn + .04, 'calf_l')
        for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            q = [P[f'{f}_0{i}_l'] for i in (1, 2, 3)]; tip = q[2] + norm(q[2] - q[1]) * .030; limb(P['hand_l'] + (q[0] - P['hand_l']) * .22, q[0], .0062, 'hand_l')
            for i in range(3): limb(q[i], (q + [tip])[i + 1], .0062 - .0007 * i, f'{f}_0{i + 1}_l')
            horn(m, [tip - norm(tip - q[2]) * .006, tip + norm(tip - q[2]) * .02, tip + norm(tip - q[2]) * .042 + A(0, -.010, 0)], .0058, f'{f}_03_l', n=6)
        wr = P['hand_l']; bone(lambda p: smin(egg(p, wr + A(.006, -.006, .012), (.018, .016, .014)), egg(p, wr + A(.010, -.012, -.010), (.017, .015, .014)), .006), wr - .04, wr + .05, 'hand_l')
        ft, bl = P['foot_l'], P['ball_l']; bone(lambda p: smin(egg(p, A(ft[0], .030, ft[2] - .040), (.024, .028, .040)), egg(p, A(ft[0], .050, ft[2] + .008), (.030, .026, .045)), .02), A(ft[0] - .06, 0, ft[2] - .1), A(ft[0] + .06, .10, ft[2] + .08), 'foot_l')
        for i in range(5): x = bl[0] + (i - 2) * .019; limb(A(ft[0] + (i - 2) * .011, .050, ft[2] + .035), A(x, .020, bl[2]), .0075, 'foot_l'); limb(A(x, .018, bl[2] + .008), A(x * 1.02, .010, bl[2] + .052 - abs(i - .5) * .006), .0065, 'ball_l')
        sc = P['upperarm_l'] + A(-.045, -.045, -.055); bone(lambda p: smax(egg(p, sc, (.055, .085, .034)), -egg(p, sc + A(0, 0, .030), (.060, .09, .030)), .006), sc - .1, sc + .1, 'clavicle_l')
        # ribs
        spz = lambda y: np.interp(y, [1.0, 1.1, 1.25, 1.4, 1.5], [-.030, -.045, -.075, -.085, -.045])
        for i in range(11):
            y = 1.435 - i * .034; wd = np.interp(i, [0, 2, 6, 10], [.070, .115, .150, .125]); dp = np.interp(i, [0, 3, 7, 10], [.10, .165, .185, .13]); a = np.linspace(.05, 1 if i < 7 else .72 if i < 9 else .5, 20) * PI; drop = np.interp(i, [0, 10], [.03, .085]); z0 = spz(y); r = .0075 * np.ones(20); pts = np.stack([np.sin(a) * wd, y - drop * np.sin(np.minimum(a, 2.1) * .75) + .02 * smooth(2.2, PI, a), z0 + (1 - np.cos(a)) / 2 * dp], 1)
            m.tube(pts, r, 8, 'bone', 'horn', 'skin2', {'spine_03': 1.0} if i < 6 else {'spine_02': .7, 'spine_03': .3}, uv=8, flat=(.75, 1.5))
        hip = P['thigh_l']; bone(lambda p: smin(smax(egg(p, A(.085, 1.0, -.03), (.075, .095, .070)), -egg(p, A(.055, 1.02, .02), (.070, .11, .070)), .012), smin(path(p, [A(.10, .92, -.02), A(.07, .87, .035), A(.012, .885, .055)], [.022, .013, .013]), path(p, [A(.10, .92, -.02), A(.055, .84, -.035), A(.045, .87, .03)], [.018, .014, .010]), .02), .02), A(-.02, .78, -.14), A(.19, 1.12, .12), 'pelvis', .008)
        m.mirror(st)
        # spine and breastbone
        for i in range(21):
            y = .955 + i * .0305; z = spz(y); r = np.interp(i, [0, 20], [.024, .015]); B = 'pelvis' if i < 2 else 'spine_01' if i < 5 else 'spine_02' if i < 10 else 'spine_03' if i < 17 else 'neck'
            bone(lambda p: smin(smax(np.hypot(p[:, 0], p[:, 2] - z) - r * (1 + .15 * np.cos((p[:, 1] - y) * 200)), np.abs(p[:, 1] - y) - .0115, .004), smin(cone(p, A(0, y, z - r), A(0, y - .016, z - r - .034), .007, .004), cone(np.abs(p) * [1, 1, 0] + p * [0, 0, 1], A(.01, y, z - r * .8), A(.036, y + .004, z - r - .008), .007, .004), .006), .006), A(-.06, y - .04, z - .09), A(.06, y + .03, z + .04), B, .0065, .5)
        bone(lambda p: egg(p, A(0, 1.30, .088), (.020, .115, .009)), A(-.04, 1.16, .05), A(.04, 1.44, .12), 'spine_03')
        # skull
        E = b.J['joint-l-eye']; c = A(0, E[1] + .045, E[2] - .068)
        def sk(p):
            q = np.stack([np.abs(p[:, 0]), p[:, 1] - E[1], p[:, 2] - E[2]], 1); d = egg(q, (0, .050, -.070), (.078, .080, .098)); d = smin(d, egg(q, (0, -.030, -.010), (.052, .050, .046)), .030); d = smin(d, cone(q, (.028, .024, .024), (.058, .014, -.002), .013, .012), .012); d = smin(d, path(q, [A(.036, -.026, .020), A(.062, -.022, -.010), A(.070, -.008, -.055)], [.013, .011, .008]), .010); d = smin(d, egg(q, (0, -.058, .012), (.031, .020, .026)), .014)
            d = smax(d, -egg(q, (.032, -.001, .022), (.0205, .0185, .036)), .006); d = smax(d, -egg(q, (.008, -.034, .038), (.0095, .017, .022)), .004); d = smax(d, -egg(q, (.072, .000, -.030), (.020, .034, .030)), .012); return smax(d, -egg(q, (0, -.075, -.050), (.034, .032, .050)), .01)
        m.sdf(lambda p: sk(p) + .0007 * np.sin(p[:, 0] * 260 + np.sin(p[:, 1] * 90) * 2) * np.sin(p[:, 2] * 240), c - A(.10, .15, .13), c + A(.10, .13, .14), .0040, 'bone', 'horn', 'skin2', 'head', uv=5, keep=.55)
        def jw(p): q = np.stack([np.abs(p[:, 0]), p[:, 1] - E[1], p[:, 2] - E[2]], 1); return path(q, [A(.056, -.030, -.055), A(.052, -.085, -.045), A(.030, -.108, .004), A(0, -.110, .022)], [.009, .012, .013, .014], .014)
        m.sdf(jw, c - A(.09, .20, .10), c + A(.09, .0, .14), .0042, 'bone', 'horn', 'skin2', 'jaw', uv=5, keep=.55)
        for i in range(-6, 7):
            a = i * .20; x, z = np.sin(a) * .031, E[2] + .004 + np.cos(a) * .030 - .004; fang = 1.6 if abs(i) == 3 else 1; horn(m, [A(x, E[1] - .066, z - .002), A(x * 1.02, E[1] - .084 - .006 * (fang - 1), z)], .0044, 'head', n=5, sides=6); horn(m, [A(x * .97, E[1] - .108, z - .002), A(x * .98, E[1] - .090, z)], .0040, 'jaw', n=5, sides=6)
        for s in (1, -1): m.sdf(lambda p, s=s: ball(p, A(s * .031, E[1], E[2] - .002), .0085), A(s * .031 - .02, E[1] - .02, E[2] - .02), A(s * .031 + .02, E[1] + .02, E[2] + .02), .004, 'plain', 'glow', None, 'head')
        # broken arrows, rags and a torn shroud
        rng = np.random.default_rng(3)
        for i in range(7):
            p = A(rng.uniform(-.12, .12), rng.uniform(1.15, 1.42), .02); d = norm(A(rng.uniform(-.5, .5), rng.uniform(.0, .6), rng.choice([-1, 1]))); m.tube([p, p + d * .34], .0042, 5, 'wood', 'straw', w='spine_03')
            for k in range(3): a = k * TAU / 3; s = norm(np.cross(d, A(np.cos(a), np.sin(a), .3))); m.ribbon(np.stack([p + d * .27, p + d * .34]), .022, s, 'feather', 'cloth', 'skin2', 'spine_03')
        w.loincloth(m, b, F, 'hemp', 'cloth', 'skin2', .55)
        def shroud(uu, v): a = (uu - .5) * 2; th = PI - a * 1.9; e = 1 - .35 * np.abs(np.sin(uu * 37)) * v; y = 1.50 - .62 * v * e - .10 * np.abs(a) ** 2; p = F.torso(np.clip(y, 1.0, 1.45), th, .020 + .05 * v); p[:, 1] = y; p[:, 0] *= 1 + .25 * v; return p
        m.surf(shroud, 70, 18, 'hemp', 'cloth', 'skin2', lambda p: w._three(m, p, np.clip((1.47 - p[:, 1]) / .7, 0, 1)), uv=(3, 2))
    return b, make, None

# --- the earth spider ----------------------------------------------------------------------------------
class Rig:
    def __init__(self, bones): self.bones = [b for b, _, _ in bones]; self.parent = {b: p for b, p, _ in bones}; self.P = {b: np.asarray(q, float) for b, _, q in bones}
LEG = [(.95, .55), (.28, .75), (-.38, .75), (-1.05, .62)]
def spider():
    R = [('body', None, A(0, .95, 0)), ('abdomen', 'body', A(0, 1.0, -.45)), ('head', 'body', A(0, .95, .45)), ('fang_l', 'head', A(.10, .82, .80)), ('fang_r', 'head', A(-.10, .82, .80))]
    for i, (a, _) in enumerate(LEG):
        for s, sx in (('l', 1), ('r', -1)): d = A(np.cos(a) * sx, 0, np.sin(a)); o = A(0, .92, .10) + d * .30; k1 = o + d * .75 + A(0, .85, 0); k2 = k1 + d * .80 + A(0, -.75, 0); f = k2 + d * .28 + A(0, -1.02, 0); R += [(f'leg{i}a_{s}', 'body', o), (f'leg{i}b_{s}', f'leg{i}a_{s}', k1), (f'leg{i}c_{s}', f'leg{i}b_{s}', k2), (f'leg{i}t_{s}', f'leg{i}c_{s}', f)]
    b = Rig(R)
    def make(m):
        P = b.P; rng = np.random.default_rng(6); tex = lambda p: (np.where(p[:, 1] > .95, 16., 15.), np.full(len(p), float(C['skin2'])), np.full(len(p), float(C['lacquer'])))
        bd = both(lambda p: smin(smin(egg(p, (0, .95, .08), (.36, .26, .46)), egg(p, (0, .98, .52), (.25, .22, .30)), .12), egg(p, (.13, 1.10, .60), (.09, .07, .12)), .05) + .008 * np.sin(p[:, 2] * 30) * np.sin(p[:, 0] * 26))
        m.sdf(bd, A(-.5, .6, -.5), A(.5, 1.35, .95), .026, 'tiger', 'skin2', 'lacquer', lambda p: w._two(m, p, 'body', 'head', smooth(.25, .5, p[:, 2])), uv=2.4, keep=.6)
        ab = lambda p: smin(egg(p, (0, 1.18, -1.05), (.62, .55, .78)), egg(p, (0, .98, -1.80), (.10, .12, .16)), .2) + .016 * np.sin(p[:, 2] * 17) * np.cos(p[:, 0] * 9)
        m.sdf(ab, A(-.75, .5, -2.1), A(.75, 1.9, -.15), .040, 'tiger', 'skin2', 'lacquer', 'abdomen', uv=1.6, keep=.6)
        # a skull shaped mark on the abdomen
        for s in (1, -1): m.sdf(lambda p, s=s: egg(p, (s * .22, 1.62, -1.12), (.13, .09, .17)), A(s * .22 - .2, 1.5, -1.4), A(s * .22 + .2, 1.75, -.9), .03, 'lacquer', 'lacquer', None, 'abdomen')
        ey = [(.085, 1.06, .80, .050), (.17, 1.10, .70, .036), (.045, 1.15, .74, .028), (.21, 1.03, .64, .026)]
        for x, y, z, r in ey:
            for s in (1, -1): m.sdf(lambda p, s=s: ball(p, (s * x, y, z), r), A(s * x, y, z) - r * 1.3, A(s * x, y, z) + r * 1.3, r * .3, 'plain', 'glow', None, 'head')
        for s, B in ((1, 'fang_l'), (-1, 'fang_r')): c = P[B]; m.sdf(lambda p, s=s: smin(egg(p, c + A(0, .02, -.02), (.075, .10, .085)), egg(p, c + A(0, -.06, .05), (.05, .06, .05)), .04), c - .2, c + .2, .018, 'hide', 'skin2', 'lacquer', B, uv=3); horn(m, [c + A(0, -.08, .06), c + A(-s * .01, -.20, .10), c + A(-s * .05, -.32, .04)], .036, B, col='horn')
        for i in range(4):
            for s in 'lr':
                q = [P[f'leg{i}{k}_{s}'] for k in 'abct']; r = [.075, .062, .040, .012]
                for k in range(3):
                    B = f'leg{i}{"abc"[k]}_{s}'; a, c = q[k], q[k + 1]; t = np.linspace(0, 1, 9); prof = np.interp(t, [0, .12, .45, .9, 1], [.75, 1.0, 1.05, .8, .9]) * (r[k] + (r[k + 1] - r[k]) * t * (1 if k == 2 else .6)); m.tube(a + (c - a) * t[:, None], prof, 9, 'tiger' if k < 2 else 'lacquer', 'skin2' if k < 2 else 'lacquer', 'lacquer', w=B, uv=2.2)
                    if k < 2: m.sdf(lambda p, c=c, k=k: ball(p, c, r[k + 1] * 1.12), c - .1, c + .1, .03, 'lacquer', 'lacquer', None, B)
                    for j in range(int(26 * max(m.lod, .25))): tt = rng.random(); d = norm(np.cross(c - a, rng.normal(0, 1, 3))); lock(m, a + (c - a) * tt + d * r[k] * .6, norm(d + (c - a) * .5), rng.uniform(.08, .18), .0065, .2, B, seg=4)
        for i in range(int(420 * max(m.lod, .2))):
            a, e = rng.uniform(0, TAU), rng.uniform(-.2, 1.4); d = A(np.cos(a) * np.cos(e), np.sin(e), np.sin(a) * np.cos(e)); ab_ = i % 3; o = (A(0, 1.18, -1.05) + d * A(.62, .55, .78) * .97) if ab_ else (A(0, .97, .10) + d * A(.36, .26, .46) * .97); lock(m, o, norm(d + A(0, .1, -.7)), rng.uniform(.10, .24), .0085, .3, 'abdomen' if ab_ else 'body', seg=4)
    return b, make, None

# --- dragons -----------------------------------------------------------------------------------------------
def dragon_head(m, B, hero=True, crown='antler'):
    """Head joint at the origin, looking along +z, about 1.3 long."""
    rng = np.random.default_rng(12); lod = m.lod
    def upper(p):
        q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1); d = egg(q, (0, .09, .13), (.25, .225, .36)); d = smin(d, cone(q, (0, .055, .34), (0, -.005, 1.02), .185, .118), .10); d = smin(d, egg(q, (.075, .055, 1.08), (.078, .070, .092)), .05); d = smin(d, path(q, [A(.075, .215, .60), A(.165, .270, .40), A(.255, .315, .12)], [.035, .062, .030]), .045); d = smin(d, egg(q, (.205, -.03, .20), (.115, .125, .19)), .07); d = smin(d, path(q, [A(.085, -.070, 1.08), A(.135, -.085, .80), A(.185, -.085, .42)], [.034, .032, .040]), .035)
        d = smin(d, cone(q, (0, .175, .55), (0, .095, .98), .028, .018), .05); d = smax(d, -ball(q, (.088, .098, 1.165), .030), .018); d = smax(d, -egg(q, (.190, .150, .435), (.078, .062, .080)), .025); wr = np.sin(q[:, 2] * 62 + q[:, 0] * 18) * smooth(.45, .62, q[:, 2]) * smooth(1.02, .92, q[:, 2]) * smooth(.0, .06, q[:, 1]); return smax(d + .006 * wr, -(q[:, 1] + .112), .02)
    m.sdf(upper, A(-.42, -.2, -.3), A(.42, .45, 1.3), .0145, 'scales', 'skin', 'skin2', B('head'), uv=2.6, keep=.45, color=lambda p: (np.where(p[:, 2] > .62, 15., 12.), np.full(len(p), float(C['skin'])), np.where(p[:, 2] > .62, float(C['skin']), float(C['skin2']))))
    def lower(p): q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1); d = path(q, [A(.185, -.14, .10), A(.160, -.185, .45), A(.085, -.195, .92), A(0, -.195, 1.02)], [.060, .052, .046, .050], .05); d = smin(d, egg(q, (0, -.215, .52), (.13, .050, .46)), .06); return smax(d, q[:, 1] + .135, .015)
    m.sdf(lower, A(-.32, -.34, -.05), A(.32, -.08, 1.15), .0145, 'scales', 'skin', 'skin2', B('jaw'), uv=2.6, keep=.45)
    # mouth: palate, tongue, teeth
    m.surf(lambda u, v: np.stack([(u - .5) * 2 * np.interp(v, [0, .7, 1], [.17, .10, .05]), -.112 + .03 * np.cos((u - .5) * PI), .10 + v * .95], 1), 8, 10, 'hide', 'lace', None, B('head'), out=(0, -1, 0), uv=(1, 3))
    m.surf(lambda u, v: np.stack([(u - .5) * 2 * np.interp(v, [0, .7, 1], [.17, .10, .05]), -.150 - .02 * np.cos((u - .5) * PI), .10 + v * .90], 1), 8, 10, 'hide', 'lace', None, B('jaw'), out=(0, 1, 0), uv=(1, 3))
    t = np.linspace(0, 1, 14); m.tube(np.stack([0 * t, -.125 + .03 * np.sin(t * 5), .20 + t * .72], 1), .052 * (1 - t ** 3 * .85), 9, 'hide', 'lace', w=B('jaw'), flat=(1.3, .4), uv=4)
    for s in (1, -1):
        for i in range(11): f = i / 10; z = .40 + .66 * f; x = np.interp(z, [.4, .8, 1.06], [.175, .130, .080]); L_ = .085 if i in (9,) else .075 if i == 5 else .042 + .012 * (i % 2); horn(m, [A(s * x, -.095, z), A(s * (x + .006), -.095 - L_ * .5, z + .006), A(s * x, -.095 - L_, z - .012)], .0155 if L_ > .06 else .0115, B('head'), n=7, sides=7); 
        for i in range(10): f = i / 9; z = .42 + .54 * f; x = np.interp(z, [.4, .8, 1.0], [.150, .105, .060]); L_ = .090 if i == 9 else .038 + .010 * (i % 2); horn(m, [A(s * x, -.150, z), A(s * (x + .004), -.150 + L_ * .5, z + .004), A(s * x, -.150 + L_, z - .008)], .0145 if L_ > .06 else .0105, B('jaw'), n=7, sides=7)
        # eye and lids
        c = A(s * .172, .150, .425); m.add(*_ball(c, .062, A(s * .82, .16, .55)), 'plain', 'skin', None, B('head'), None, None, 'eye')
        for y0, a in ((.045, 1), (-.047, -1)): q = np.linspace(-1, 1, 11); m.tube(np.stack([s * (.214 + .026 * (1 - q ** 2)), .150 + 1.12 * y0 * (1 - q ** 2 * .9) + .012 * -q * a, .425 + q * .078], 1), .014 * (1.2 - q ** 2 * .5), 7, 'hide', 'skin', 'skin2', w=B('head'), uv=6)
        # horns, ears, barbels
        if crown == 'antler':
            o = A(s * .115, .285, .02); main = [o, o + A(s * .06, .13, -.13), o + A(s * .15, .24, -.33), o + A(s * .17, .42, -.52)]; horn(m, main, .040, B('head'), n=26, ridges=1); horn(m, [main[1] + A(0, -.01, 0), main[1] + A(s * .02, .13, .05), main[1] + A(s * .06, .24, .04)], .024, B('head'), n=12); horn(m, [main[2], main[2] + A(s * .12, .07, -.06), main[2] + A(s * .20, .18, -.08)], .022, B('head'), n=12)
        else: o = A(s * .13, .27, .03); horn(m, [o, o + A(s * .08, .14, -.16), o + A(s * .10, .20, -.42), o + A(s * .02, .30, -.66)], .052, B('head'), n=26, ridges=1); horn(m, [A(s * .22, .15, .0), A(s * .34, .20, -.16), A(s * .36, .26, -.36)], .030, B('head'), n=14, ridges=1)
        e = np.linspace(0, 1, 9)[:, None]; m.ribbon(A(s * .24, .13, .02) + A(s * .22, .05, -.28) * e + A(0, .05, 0) * np.sin(e * PI), .13 * np.sin(np.clip(e[:, 0] * .9 + .1, 0, 1) * PI) ** .6 + .004, A(0, 1, .3), 'hide', 'skin', 'skin2', B('head'), .012, 4)
        t = np.linspace(0, 1, 30); base = A(s * .120, .02, 1.12); wb = np.stack([s * (.0 + .55 * t ** .8 + .10 * np.sin(t * 7)), .10 * np.sin(t * 5) - .10 * t, .10 * np.sin(t * PI) - 1.0 * t ** 1.4], 1) + base; m.tube(wb, .017 * (1 - t) ** .7 + .002, 7, 'hide', 'skin2', 'skin', w=lambda p, s=s: _chainw(m, [B('head'), B(f'wh1_{"l" if s > 0 else "r"}'), B(f'wh2_{"l" if s > 0 else "r"}'), B(f'wh3_{"l" if s > 0 else "r"}')], np.clip(np.abs(p[:, 0] - base[0]) / .60 * 3, 0, 3)), uv=6)
        for i in range(5): z = -.02 + .1 * i; horn(m, [A(s * .235, -.06 - .02 * i, z), A(s * .33, -.09 - .01 * i, z - .08), A(s * .38, -.08, z - .20)], .020, B('head'), n=9, sides=6)
    # beard and mane
    for i in range(int(80 * max(lod, .3))): s = rng.uniform(-1, 1); z = rng.uniform(.25, .95); lock(m, A(s * np.interp(z, [.2, .95], [.15, .06]), -.225, z), norm(A(s * .5, -1, -.55)), rng.uniform(.14, .34), .011, .1, B('jaw'), (0, 0, -.5), seg=6)
    for i in range(int(230 * max(lod, .3))):
        a = rng.uniform(-2.3, 2.3); r = rng.uniform(.88, 1.0); z = rng.uniform(-.24, .06); o = A(np.sin(a) * .245 * r, .07 + np.cos(a) * .225 * r, z); d = norm(A(np.sin(a) * .75, .35 + np.cos(a) * .45, -1)); lock(m, o, d, rng.uniform(.35, .75), .021, .12, B('head') if B('b0') is None else {B('head'): .55, B('b0'): .45}, A(np.sin(a * 3) * .2, 0, -.2), .35, 8)
def _ball(c, r, look, n=14):
    """Sphere with an iris map centred on the direction look."""
    d = norm(look); x = norm(np.cross(A(0, 1, 0), d)); y = np.cross(d, x); u, v = np.meshgrid(np.linspace(0, TAU, 2 * n + 1), np.linspace(0, PI, n + 1)); u, v = u.ravel(), v.ravel(); N = np.outer(np.cos(v), d) + np.outer(np.sin(v) * np.cos(u), x) + np.outer(np.sin(v) * np.sin(u), y); q = np.arange((n + 1) * (2 * n + 1)).reshape(n + 1, -1); a, b, e, f = q[:-1, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(); tri = np.concatenate([np.stack([a, e, b], 1), np.stack([b, e, f], 1)]); rr = v / 1.25 * .5; return c + N * r, tri, np.stack([.5 + np.cos(u) * rr, .5 + np.sin(u) * rr], 1)
def _chainw(m, names, t):
    n = len(names); W = np.zeros((len(t), len(m.bones))); i = np.clip(np.floor(t).astype(int), 0, n - 1); f = np.clip(t - i, 0, 1); j = np.minimum(i + 1, n - 1); k = np.arange(len(t)); ids = np.array([m.idx[x] for x in names]); W[k, ids[i]] += 1 - f; W[k, ids[j]] += f; return W
def serpent_body(m, n, step, rad, z0=0.0, fins=True, per=5):
    """A tube of scales along -z with belly plates and a crest of flames."""
    names = [f'b{i}' for i in range(n)]; Lg = (n - 1) * step; W = lambda p: _chainw(m, names, np.clip((z0 - p[:, 2]) / step, 0, n - 1)); R = lambda z: rad((z0 - z) / Lg)
    ap = 2.15  # half angle of the scaled back
    m.surf(lambda u, v: (lambda a, z: np.stack([np.sin(a) * R(z), np.cos(a) * R(z) * 1.04, z], 1))((u - .5) * 2 * ap, z0 - v * Lg), 26, n * per, 'scales', 'skin', 'skin2', W, uv=(5, Lg * 1.75), out=None)
    keep, m.lod = m.lod, 1.0; rows = int(n * (3 if keep > .5 else 1.5))
    def belly(u, v):
        a = PI + (u - .5) * 2 * (PI - ap + .05); z = z0 - v * Lg; f = (v * rows) % 1; r = R(z) * (1 + .055 * f ** .6); return np.stack([np.sin(a) * r, np.cos(a) * r * 1.04, z], 1)
    m.surf(belly, 8, rows * 3, 'bone', 'horn', 'skin2', W, uv=(1, rows * .5)); m.lod = keep
    if fins:
        k = int(Lg / (.17 if keep > .5 else .34)); rng = np.random.default_rng(8)
        for i in range(k):
            z = z0 - (i + .5) / k * Lg * .985; r = R(z); s = r * (1.05 if i % 2 else .72); x = .05 * r * (-1) ** i; pts = [A(x, r * .96, z), A(x, r + s * .55, z - s * .30), A(x * 2, r + s * .95, z - s * 1.05)]; horn(m, pts, .115 * r + .008, W, 'hair', 'hair', n=8, sides=6, flat=(.35, 1.4), uv=2)
def _outward_axis(p, nr): return np.einsum('ij,ij->i', nr, p * [1, 1, 0]).sum() >= 0
def leg(m, o, s, names, k=1.0, hind=False):
    """Eagle clawed leg: thigh, shank, foot with four toes."""
    sg = -1 if s == 'r' else 1; K, An, Ft = [m.rig.P[x] for x in names[1:]]; o = m.rig.P[names[0]]
    m.sdf(lambda p: smin(egg(p, o + A(sg * .02, -.05, 0) * k, A(.17, .26, .24) * k), cone(p, o, K, .15 * k, .09 * k), .08 * k), np.minimum(o, K) - .30 * k, np.maximum(o, K) + .30 * k, .030 * k, 'scales', 'skin', 'skin2', names[0], uv=2.2, keep=.6)
    m.sdf(lambda p: smin(cone(p, K, An, .092 * k, .055 * k), ball(p, K, .10 * k), .04 * k), np.minimum(K, An) - .14 * k, np.maximum(K, An) + .14 * k, .024 * k, 'scales', 'skin', 'skin2', names[1], uv=2.2, keep=.6)
    m.sdf(lambda p: egg(p, An + A(0, -.03, .05) * k, A(.10, .065, .13) * k), An - .2 * k, An + .25 * k, .022 * k, 'scales', 'skin', 'skin2', names[2], uv=2.2, keep=.6)
    for a in (-.65, -.12, .42, PI):
        d = A(np.sin(a), 0, np.cos(a)); q = An + A(0, -.05, .05) * k; e = q + d * .22 * k + A(0, .035, 0) * k; f = e + d * .10 * k + A(0, -.05, 0) * k; m.sdf(lambda p: path(p, [q, e, f], [.045 * k, .038 * k, .030 * k], .02), np.minimum(q, f) - .07 * k, np.maximum(q, f) + A(.07, .10, .07) * k, .018 * k, 'scales', 'skin', 'skin2', names[2], uv=3); horn(m, [f - d * .015 * k, f + d * .07 * k + A(0, -.01, 0) * k, f + d * .13 * k + A(0, -.09, 0) * k], .026 * k, names[2], n=9)
    rng = np.random.default_rng(3)
    for i in range(int(46 * max(m.lod, .3))): t = rng.random(); lock(m, K + (An - K) * t * .8 + A(sg * .05, 0, -.05) * k, norm(A(sg * .5, .5, -1)), rng.uniform(.18, .42) * k, .017 * k, -.2, names[1], seg=6)
N_D, STEP = 30, .46
def dragon():
    H = A(0, 0, 0); R = [('head', None, H), ('jaw', 'head', A(0, -.10, .10))] + [(f'wh{i}_{s}', 'head', A(.12 + .20 * i, 0, 1.0 - .28 * i) * [1 if s == 'l' else -1, 1, 1]) for s in 'lr' for i in (1, 2, 3)] + [(f'b{i}', None, A(0, 0, -.10 - i * STEP)) for i in range(N_D)]
    for t, i in (('f', 6), ('h', 17)):
        for s, sg in (('l', 1), ('r', -1)): o = A(sg * .30, -.12, -.10 - i * STEP); K = o + A(sg * .26, -.34, -.18); An = K + A(sg * .06, -.42, .22); R += [(f'{t}a_{s}', f'b{i}', o), (f'{t}b_{s}', f'{t}a_{s}', K), (f'{t}c_{s}', f'{t}b_{s}', An), (f'{t}t_{s}', f'{t}c_{s}', An + A(0, -.08, 0))]
    b = Rig(R)
    def make(m):
        m.rig = b; dragon_head(m, lambda n: n); prof = lambda v: np.interp(v, [0, .06, .22, .45, .65, .85, .97, 1], [.235, .225, .35, .40, .34, .20, .07, .02]); serpent_body(m, N_D, STEP, prof, -.10)
        for t in 'fh':
            for s in 'lr': leg(m, None, s, [f'{t}{x}_{s}' for x in 'abct'])
        rng = np.random.default_rng(9)
        for i in range(int(70 * max(m.lod, .3))): z = -.10 - (N_D - 1) * STEP + rng.uniform(0, .7); a = rng.uniform(0, TAU); lock(m, A(0, 0, z), norm(A(np.sin(a) * .6, np.cos(a) * .8, -1)), rng.uniform(.5, 1.1), .035, 0, f'b{N_D - 1}', A(0, np.cos(a) * .3, -.3), .35, 8)
    return b, make, None
N_O = 16
def orochi():
    """One of the eight necks; the runtime grows them all from one body."""
    b = Rig([('head', None, A(0, 0, 0)), ('jaw', 'head', A(0, -.10, .10))] + [(f'wh{i}_{s}', 'head', A(.12 + .20 * i, 0, 1.0 - .28 * i) * [1 if s == 'l' else -1, 1, 1]) for s in 'lr' for i in (1, 2, 3)] + [(f'b{i}', None, A(0, 0, -.10 - i * .5)) for i in range(N_O)])
    def make(m): m.rig = b; m.lod *= .7; dragon_head(m, lambda n: n, crown='swept'); serpent_body(m, N_O, .5, lambda v: np.interp(v, [0, .06, .3, 1], [.235, .23, .33, .62]), -.10, per=4)
    return b, make, None
def orochi_body():
    b = Rig([('root', None, A(0, 0, 0))])
    def make(m):
        def f(p): d = egg(p, (0, .7, -1.2), (3.4, 2.3, 3.6)); d = smin(d, egg(p, (0, 1.9, .2), (2.7, 1.2, 1.9)), .8); return d + .05 * np.sin(p[:, 0] * 4 + np.sin(p[:, 2] * 3)) * np.sin(p[:, 2] * 3.4)
        m.sdf(f, A(-4, -.3, -5.4), A(4, 3.6, 2.6), .16, 'scales', 'skin', 'skin2', 'root', uv=1.1, keep=.7)
        rng = np.random.default_rng(2)
        for i in range(8):  # tails
            a = -2.4 + i * .62 + PI; t = np.linspace(0, 1, 26); s = np.sin(t * 7 + i) * .7 * t; d, e = A(np.sin(a), 0, np.cos(a)), A(np.cos(a), 0, -np.sin(a)); pts = A(0, .5, -1.6) + np.outer(t * 7.5, d) + np.outer(s, e) + np.outer(np.sin(t * PI) * .5 + t ** 3 * 1.2, A(0, 1, 0)); m.tube(pts, .62 * (1 - t) ** .8 + .02, 16, 'scales', 'skin', 'skin2', w='root', uv=1.6)
            for k in range(3, 24): p = pts[k]; r = .62 * (1 - t[k]) ** .8; horn(m, [p + A(0, r * .9, 0), p + A(0, r * 1.5, 0) + d * r * .4, p + A(0, r * 1.7, 0) + d * r * 1.1], .16 * r + .01, 'root', 'hair', 'hair', n=6, sides=5, flat=(.4, 1.3))
        for i in range(90): x, z = rng.uniform(-2.6, 2.6), rng.uniform(-3.6, .6); y = 2.0 * np.sqrt(max(0, 1 - (x / 3.4) ** 2 - ((z + 1.2) / 3.6) ** 2)) + .85; q = A(x, y, z); s = rng.uniform(.25, .7); horn(m, [q - A(0, .15, 0), q + A(x * .08, s * .7, -.1), q + A(x * .12, s, -.4 * s)], .10 * s + .02, 'root', 'horn', 'bone', n=7, sides=6)
    return b, make, None

ALL = {'oni': oni, 'kappa': kappa, 'tengu': tengu, 'gashadokuro': gashadokuro, 'spider': spider, 'dragon': dragon, 'orochi': orochi, 'orochi_body': orochi_body}
def bake(name):
    b, make, paint = ALL[name](); r = {}
    for suf, l in (('', 1.0), ('.lo', .34)):
        m = Mesh(b.bones); m.lod = l; m.body = b if isinstance(b, Body) else None; m.rig = b; make(m); d = m.merged()
        if suf: d = cast.lighter(d)
        big = not isinstance(b, Body); bake_ao(d, cell=.012 if not big else .08 if name == 'orochi_body' else .035)
        r[suf] = save(f'{cast.ROOT}/{name}{suf}.bin', d, [[n, b.parent[n], b.P[n].round(5).tolist()] for n in b.bones])
    if paint: paint()
    return name, r
