"""Weapons and other things held or worn. Grip at the origin, blade along +y,
cutting edge towards +z."""
import numpy as np
from forge import *
PI, TAU = np.pi, 2 * np.pi
A = lambda *v: np.array(v, float)
def blade(m, length=.72, curve=.018, w0=.031, w1=.021, th=.0072, y0=.0, sweep=1.0):
    """Curved single edged blade with ridge, temper line and point."""
    n = 40
    def sp(t): return np.stack([0 * t, y0 + length * t, -curve * 4 * (t * (1 - t) - .0) * -1 * sweep], 1)
    t = np.linspace(0, 1, n); c = sp(t); tg = norm(np.gradient(c, axis=0)); back = norm(np.cross(tg, A(1, 0, 0))) ; back = np.where((back[:, 2] > 0)[:, None], -back, back)
    wd = w0 + (w1 - w0) * t; tip = smooth(.94, 1.0, t); w_ = wd * (1 - tip ** 1.5 * .97)
    # profile across: edge -> ridge -> back
    for s in (1, -1):
        rows = []; prof = [(0, 0), (.36, .72), (.68, 1), (.97, .72), (1, 0)]
        P, UV = [], []
        for v, x in prof: P.append(c - back * (wd * .5)[:, None] + back * ((wd - w_) * (1.0) + w_ * v)[:, None] + A(1, 0, 0) * (s * x * th / 2 * (1 - .75 * tip))[:, None] if False else c + back * (wd * .5 - w_ * (1 - v))[:, None] + A(1, 0, 0) * (s * x * th / 2 * (1 - .75 * tip))[:, None]); UV.append(np.stack([t * length * 5, np.full(n, v)], 1))
        P = np.array(P); k = len(prof); q = np.arange(k * n).reshape(k, n); a, b, d, e = q[:-1, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(); tri = np.concatenate([np.stack([a, b, d], 1), np.stack([b, e, d], 1)])
        if s < 0: tri = tri[:, ::-1]
        # crisp facets: normals per strip
        for r in range(k - 1):
            sel = q[r:r + 2].ravel(); pp = P.reshape(-1, 3)[sel]; m2 = np.arange(n - 1); tr = np.concatenate([np.stack([m2, m2 + 1, m2 + n], 1), np.stack([m2 + 1, m2 + n + 1, m2 + n], 1)]); tr = tr if s < 0 else tr[:, ::-1]
            m.add(pp, tr, np.array(UV).reshape(-1, 2)[sel], 'blade', 'steel', 'crest')
def tsuba(m, y, r=.038, kind='mokko'):
    f = lambda th: r * (1 + (.05 * np.cos(4 * th) if kind == 'mokko' else 0)); t = .0026
    for s in (1, -1): m.surf(lambda u, v: np.stack([np.sin(u * TAU) * f(u * TAU) * (.18 + .82 * v) * .93, np.full(len(u), y + s * t + s * .0008 * np.sin(u * TAU * 8) * (v < .8)), np.cos(u * TAU) * f(u * TAU) * (.18 + .82 * v)], 1), 40, 4, 'steel', 'steel', 'gold', closed=True, uv=(2, .6), flip=s < 0)
    th = np.linspace(0, TAU, 41); m.tube(np.stack([np.sin(th) * f(th) * .93, np.full(41, y), np.cos(th) * f(th)], 1), .0036, 8, 'steel', 'gold', closed=True)
def grip(m, y0, y1, r=.0135, wrap='wrap', col='lacquer', ito='cord'):
    m.surf(lambda u, v: np.stack([np.sin(u * TAU) * r * (.80 - .10 * np.sin(v * PI)), y0 + (y1 - y0) * v, np.cos(u * TAU) * r * (1.12 - .10 * np.sin(v * PI))], 1), 16, 8, wrap, col, ito, closed=True, uv=(1, abs(y1 - y0) / .075), flip=y1 > y0)
def katana(m, length=.72, hand=.26):
    blade(m, length, .017, y0=.012); tsuba(m, 0.0); m.surf(lambda u, v: np.stack([np.sin(u * TAU) * .0060, .004 + .026 * v, np.cos(u * TAU) * .0168], 1), 14, 1, 'steel', 'gold', None, closed=True, flip=True)
    grip(m, -.006, -hand); m.surf(lambda u, v: np.stack([np.sin(u * TAU) * .0125 * np.cos(v * 1.5), -hand - .012 * np.sin(v * 1.5), np.cos(u * TAU) * .0168 * np.cos(v * 1.5)], 1), 14, 4, 'steel', 'gold', None, closed=True)
    m.tube([A(0.0105, -.08, 0), A(.0115, -.125, 0)], .0035, 6, 'steel', 'gold')
def saya(m, length=.76):
    """Scabbard: mouth at the origin, along -y."""
    c = lambda t: np.stack([0 * t, -length * t, .017 * 4 * t * (1 - t) * -1], 1)
    f = lambda u, v: c(v) + np.stack([np.sin(u * TAU) * .0115, 0 * u, np.cos(u * TAU) * .0215 * (1 - .12 * v)], 1); m.surf(f, 18, 18, 'lacquer', 'lacquer', None, closed=True, uv=(1, 5)); m.surf(lambda u, v: c(np.ones_like(u)) + np.stack([np.sin(u * TAU) * .0125 * np.cos(v * 1.5), -.014 * np.sin(v * 1.5), np.cos(u * TAU) * .020 * np.cos(v * 1.5)], 1), 18, 4, 'steel', 'gold', None, closed=True)
    m.tube(c(np.array([0.0, .02])), .0225, 12, 'steel', 'gold', flat=(.6, 1), up=A(1, 0, 0)) if False else None
    for y in (.03, .16): m.surf(lambda u, v, y=y: c(np.full(len(u), y)) + np.stack([np.sin(u * TAU) * .0145, .010 - .02 * v, np.cos(u * TAU) * .0245], 1), 16, 1, 'steel', 'gold', None, closed=True)
    t = np.linspace(0, 1, 16)[:, None]; o = A(.016, -.12, 0); m.tube(o + A(.02, 0, 0) * np.sin(t * PI) + A(0, -.20, 0) * t + A(0, 0, .035) * np.sin(t * TAU), .0042, 6, 'plain', 'cord', uv=40)
    for k in range(5): m.tube(np.stack([np.sin(np.linspace(0, TAU, 15)) * .0165, np.full(15, -.105 - k * .0075), np.cos(np.linspace(0, TAU, 15)) * .0265], 1), .0038, 5, 'plain', 'cord', closed=True, uv=40)
def shinai(m):
    for i in range(4):
        a = i * PI / 2 + PI / 4; t = np.linspace(0, 1, 12); m.tube(np.stack([np.full(12, np.sin(a) * .0085), .02 + .80 * t, np.full(12, np.cos(a) * .0085)], 1), .0098 - .0025 * t, 7, 'wood', 'straw', 'cord', uv=4)
    for y, h, r in ((.80, .045, .0165), (.55, .018, .0185)): m.tube([A(0, y, 0), A(0, y + h, 0)], r, 12, 'leather', 'cloth2')
    m.surf(lambda u, v: np.stack([np.sin(u * TAU) * .038 * v, .006 + .0 * v, np.cos(u * TAU) * .038 * v], 1), 24, 2, 'leather', 'cord', None, closed=True, thick=.006, flip=False)
    m.tube([A(0, 0, 0), A(0, -.29, 0)], .0155, 12, 'leather', 'cloth2'); m.tube([A(0, .82, .019), A(0, .02, .021)], .0014, 4, 'plain', 'lace')
def bokken(m): blade_ = lambda t: np.stack([0 * t, -.26 + 1.0 * t, -.017 * 4 * np.clip(t - .25, 0, 1) * (1 - t) * -1], 1); t = np.linspace(0, 1, 24); m.tube(blade_(t), np.interp(t, [0, .25, .95, 1], [.0145, .0140, .0105, .003]), 10, 'wood', 'straw', 'cord', flat=(.8, 1.2), up=A(1, 0, 0), uv=3)
def polearm(m, kind='yari', L_=2.1):
    m.tube(np.stack([np.zeros(12), np.linspace(-L_ * .45, L_ * .55, 12), np.zeros(12)], 1), .0145, 10, 'lacquer', 'lacquer', uv=3); y = L_ * .55
    for k in (0, .06, .12, .30): m.tube([A(0, y - k, 0), A(0, y - k - .014, 0)], .018, 12, 'steel', 'gold')
    if kind == 'yari':
        for s in range(3): a = s * TAU / 3; t = np.array([0, .04, .9, 1]); m.surf(lambda u, v, a=a: np.stack([np.sin(a + u * TAU / 3) * np.interp(v, t, [.010, .016, .011, .0003]), y + .30 * v, np.cos(a + u * TAU / 3) * np.interp(v, t, [.010, .016, .011, .0003])], 1), 1, 10, 'blade', 'steel', 'crest', uv=(.9, 1), flip=True)
    else: blade(m, .46, .045, .036, .034, .008, y0=y, sweep=1.4)
    for i in range(18): a = i / 18 * TAU; t = np.linspace(0, 1, 5); m.tube(np.stack([np.sin(a) * (.016 + .03 * t), y - .15 - .10 * t, np.cos(a) * (.016 + .03 * t)], 1), .004 * (1.1 - t), 4, 'hair', 'lace', uv=8)
def kanabo(m, L_=1.15):
    t = np.linspace(0, 1, 14); prof = lambda v: np.interp(v, [0, .02, .30, .42, .96, 1], [.024, .020, .021, .036, .062, .045]); m.surf(lambda u, v: np.stack([np.sin(u * TAU) * prof(v), -.22 + L_ * v, np.cos(u * TAU) * prof(v)], 1), 16, 24, 'steel', 'lacquer', 'cord', closed=True, uv=(2, 6), flip=True)
    for j in range(7):
        for i in range(8): v = .46 + j * .075; a = (i + (j % 2) * .5) / 8 * TAU; p = A(np.sin(a) * prof(v), -.22 + L_ * v, np.cos(a) * prof(v)); d = A(np.sin(a), 0, np.cos(a)); m.tube([p - d * .004, p + d * .012, p + d * .034], [.013, .010, .0012], 6, 'steel', 'steel')
    for v in (.31, .43, .985): m.tube(np.stack([np.sin(np.linspace(0, TAU, 21)) * (prof(v) + .003), np.full(21, -.22 + L_ * v), np.cos(np.linspace(0, TAU, 21)) * (prof(v) + .003)], 1), .006, 6, 'steel', 'gold', closed=True)
    grip(m, .13, -.21, .023)
def shuriken(m):
    for s in (1, -1): m.surf(lambda u, v: np.stack([np.sin(u * TAU) * v * (.014 + .042 * np.abs(((u * 4) % 1) - .5) * 2 * (np.abs(((u * 4) % 1) - .5) * 2) ** 2.2), s * .003 * (1 - v), np.cos(u * TAU) * v * (.014 + .042 * np.abs(((u * 4) % 1) - .5) * 2 * (np.abs(((u * 4) % 1) - .5) * 2) ** 2.2)], 1), 48, 2, 'steel', 'steel', None, closed=True, flip=s < 0)
def kunai(m):
    m.surf(lambda u, v: np.stack([np.sin(u * TAU) * .004 * np.interp(v, [0, .3, 1], [1, 1.2, 0]), .0 + .15 * v, np.cos(u * TAU) * np.interp(v, [0, .3, 1], [.005, .018, 0])], 1), 4, 8, 'steel', 'steel', None, closed=True, flip=True); m.tube([A(0, 0, 0), A(0, -.09, 0)], .007, 8, 'wrap', 'lacquer', 'cord'); th = np.linspace(0, TAU, 17); m.tube(np.stack([0 * th, -.103 + np.cos(th) * .014, np.sin(th) * .014], 1), .003, 6, 'steel', 'steel', closed=True)
def staff(m): 
    m.tube([A(0, -.7, 0), A(0, .9, 0)], .013, 9, 'wood', 'straw', 'cord', uv=3); th = np.linspace(.3, TAU - .3, 21)
    m.tube(np.stack([np.sin(th + PI) * .065, 1.0 - np.cos(th + PI) * .075, 0 * th], 1), .006, 7, 'steel', 'gold')
    for i in range(6): a = np.linspace(0, TAU, 13); x = (-1) ** i * (.045 + .004 * i); m.tube(np.stack([x + np.sin(a) * .022, .945 - .005 * i + np.cos(a) * .022, np.sin(a + i) * .006], 1), .003, 5, 'steel', 'gold', closed=True)
def fan(m):
    for i in range(12): a = (i - 5.5) * .17; p = lambda r: A(np.sin(a) * r, np.cos(a) * r, 0); m.tube([p(0.0), p(.27)], .0022, 4, 'steel', 'lacquer')
    m.surf(lambda u, v: np.stack([np.sin((u - .5) * 2.0) * (.11 + .17 * v), np.cos((u - .5) * 2.0) * (.11 + .17 * v), .004 * np.cos(u * TAU * 12)], 1), 48, 3, 'plain', 'lace', None, thick=.0008); crest(m, A(0, .195, .006), A(0, 0, 1), A(0, 1, 0), .052, 'crest', None); crest(m, A(0, .195, -.006), A(0, 0, -1), A(0, 1, 0), .052, 'crest', None)
from wardrobe import crest
ALL = dict(katana=katana, ninjato=lambda m: katana(m, .56, .22), wakizashi=lambda m: katana(m, .42, .17), nodachi=lambda m: katana(m, 1.05, .36), saya=saya, shinai=shinai, bokken=bokken, yari=polearm, naginata=lambda m: polearm(m, 'naginata', 1.9), kanabo=kanabo, shuriken=shuriken, kunai=kunai, staff=staff, fan=fan)
