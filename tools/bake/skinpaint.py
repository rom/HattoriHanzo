"""Paints skin textures in the UV space of the base mesh: every texel knows
its place on the body, so lips, stubble, brows, scars and pores are functions
of position. Writes NAME.webp (colour) and NAME.n.webp (normal, roughness)."""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
from forge import smooth, norm, body_tris
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'tex')
hx = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)])

def raster(b, S):
    c = b.c; T = c['T']
    # curvature: how far a vertex lies below its neighbours
    tr = body_tris(b); s = np.zeros_like(b.V); d = np.zeros(len(b.V))
    for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): np.add.at(s, tr[:, i], b.V[tr[:, j]]); np.add.at(d, tr[:, i], 1)
    lap = s / np.maximum(d, 1)[:, None] - b.V; cur = np.einsum('ij,ij->i', lap, b.N) / b.u
    for _ in range(2):
        a = np.zeros(len(b.V)); 
        for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): np.add.at(a, tr[:, i], cur[tr[:, j]])
        cur = (cur + a / np.maximum(d, 1)) / 2
    A = np.concatenate([b.V, b.N, cur[:, None]], 1); buf = np.zeros((S, S, 7), np.float32); hit = np.zeros((S, S), bool)
    for q, g in zip(c['F'], c['G']):
        if g != 'body': continue
        tris = [(0, 1, 2)] + ([(0, 2, 3)] if len(q) == 4 else [])
        for t in tris:
            uv = np.array([T[q[k][1]] for k in t]) * [S, -S] + [0, S]; x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int) + 1; x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, S), min(y1, S)
            if x1 <= x0 or y1 <= y0: continue
            yy, xx = np.mgrid[y0:y1, x0:x1] + .5; (ax, ay), (bx, by), (cx, cy) = uv; D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(D) < 1e-9: continue
            w0 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / D; w1 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / D; w2 = 1 - w0 - w1; m = (w0 > -.02) & (w1 > -.02) & (w2 > -.02)
            v = w0[..., None] * A[q[t[0]][0]] + w1[..., None] * A[q[t[1]][0]] + w2[..., None] * A[q[t[2]][0]]; buf[y0:y1, x0:x1][m] = v[m]; hit[y0:y1, x0:x1] |= m
    i = distance_transform_edt(~hit, return_distances=False, return_indices=True)
    return buf[i[0], i[1]], hit

def nz(S, sc, seed): a = np.random.default_rng(seed).standard_normal((S, S)).astype(np.float32); a = gaussian_filter(a, sc); return a / a.std()

def paint(b, name, S=2048, tone='#c99a74', lips='#a8584a', stubble=.5, brows=1.0, age=0.0, scar=None, red=1.0, seed=1, creature=None, brow_col='#17110e'):
    buf, hit = raster(b, S); P, N, cur = buf[..., :3], buf[..., 3:6], buf[..., 6]; u = b.u; E = b.J['joint-l-eye']; x = P[..., 0] / u; y = (P[..., 1] - E[1]) / u; z = (P[..., 2] - E[2]) / u; ax = np.abs(x); k = S / 2048
    head = (b.V[:, 1].max() - P[..., 1]) / u < .27; face = smooth(-.075, -.045, z) * (y < .10) * (y > -.16) * head
    n1, n2, n3, n4 = nz(S, 60 * k, seed), nz(S, 18 * k, seed + 1), nz(S, 4 * k, seed + 2), nz(S, 1.2 * k, seed + 3)
    base = hx(tone); c = np.ones((S, S, 3), np.float32) * base
    mul = lambda col, t: c.__imul__(1 + (np.asarray(col) - 1) * np.asarray(t)[..., None])
    def mix(col, t): c.__iadd__((np.asarray(col) - c) * np.asarray(t)[..., None])
    g = lambda cx, cy, sx, sy, X=None: np.exp(-(((ax if X is None else X) - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)
    mul([1.05, .97, .92], np.clip(n1 * .5 + .2, -1, 1)); mul([.93, .92, .95], np.clip(n2, 0, 2) * .4); mul([1.02, 1.0, .97], n3 * .3)
    if creature is None:
        R = np.clip(g(.040, -.040, .020, .020) * .8 + g(0, -.045, .014, .016) * .9 + g(0, -.10, .02, .012) * .4 + smooth(.068, .084, ax) * head * .6 * smooth(.06, .03, np.abs(y + .01)) + g(.03, .028, .02, .008) * .3, 0, 1) * red * head
        mul([1.06, .84, .80], R * .55); mul([1.05, 1.0, .82], g(0, .055, .05, .025) * face * .35)
        ly = -.0745 + b.meta.get('mouth', 0); lip = smooth(1.25, .80, np.sqrt((x / .0265) ** 2 + ((y - ly - .001 + .003 * np.abs(x / .026)) / (.0098 - .002 * (y > ly))) ** 2)) * face; mix(hx(lips), lip * .72); mul([.45, .35, .35], np.exp(-((y - ly) / .0011) ** 2) * (ax < .027) * face * .8)
        mul([.70, .58, .56], g(.031, .012, .017, .006) * face * .6); mul([.78, .68, .70], g(.030, -.017, .014, .006) * face * (.35 + age * .5)); mul([.35, .28, .28], np.exp(-((np.hypot((ax - .031) * .62, y * 1.25) - .0088) / .0018) ** 2) * face * .35)
        st = smooth(-.050, -.066, y) * smooth(-.060, -.030, z + ax * .4) * (y > -.150) * head * (1 - lip) * smooth(.062, .050, ax * (y > -.05)); st = np.clip(st + g(0, -.060, .024, .006) * face * .9, 0, 1) * (1 - lip); rng = np.random.default_rng(seed + 9)
        mul([.82, .86, .92], st * stubble * .75); dots = (rng.random((S, S)) < .13 * stubble).astype(np.float32); dots = np.clip(gaussian_filter(dots, .55 * k) * 2.2, 0, 1); mix(hx('#1c1613'), dots * st * .5)
        sc_ = smooth(.066, .080, y + ax * .15) * head * smooth(.02, -.02, z - .02 + y * .1); sc_ = np.clip(sc_ + (z < -.10) * head * smooth(-.04, .0, y), 0, 1); mul([.68, .70, .74], sc_ * .45)
        # brows drawn hair by hair
        br = np.zeros((S, S), np.float32); arch = .0235 + .007 * np.sin(np.clip((ax - .010) / .048, 0, 1) * 2.3); w_ = np.interp(ax, [.008, .014, .035, .058], [0, .0052, .0046, .0008]); br = smooth(1.15, .55, np.abs(y - arch) / np.maximum(w_, 1e-4)) * (ax > .008) * (ax < .058) * face
        hr = np.sin((ax * 2700 + (y - arch) * 1900) + n3 * 1.6) * .5 + .5; mix(hx(brow_col), np.clip(br * (.62 + .45 * hr) * brows, 0, .95))
    else: creature(c, dict(x=x, y=y, z=z, ax=ax, P=P, N=N, n1=n1, n2=n2, n3=n3, n4=n4, head=head, face=face, g=g, mix=mix, mul=mul, u=u, E=E, hx=hx, S=S))
    cav = np.clip(cur * 260, -1, 1); mul([.62, .50, .47], np.clip(cav, 0, 1) * .75); mul([1.10, 1.08, 1.06], np.clip(-cav, 0, 1) * .35)
    # knuckles, elbows, nails keep their red from the cavities; veins on arms and hands
    vein = np.exp(-np.abs(nz(S, 14 * k, seed + 5)) * 16) * (~head); mul([.86, .93, .95], vein * .22)
    if scar:
        for (x0, y0, x1, y1, w) in scar: vx, vy = x1 - x0, y1 - y0; t = np.clip(((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy), 0, 1); d = np.hypot(x - x0 - t * vx + n3 * .0004, y - y0 - t * vy); s = smooth(w, w * .3, d) * face; mix(hx('#d99a86'), s * .75); mul([.75, .6, .6], np.exp(-((d - w) / (w * .5)) ** 2) * face * .5)
    # relief
    wr = np.zeros((S, S), np.float32)
    if creature is None:
        for i in range(4): wr -= np.exp(-((y - .050 - i * .0085 - .003 * np.sin(ax * 90 + i)) / .0011) ** 2) * smooth(.042, .020, ax) * face * (.3 + age * 1.1)
        for i in range(4): a = (i - 1.5) * .30; X, Y = ax - .049, y - .001; wr -= np.exp(-((Y - np.tan(a) * X) / .0010) ** 2) * smooth(0, .004, X) * smooth(.022, .010, X) * face * (.2 + age)
        fold = ax - (.019 + (-.048 - y) * .42); wr -= np.exp(-(fold / .0022) ** 2) * smooth(-.044, -.052, y) * smooth(-.090, -.074, y) * face * (.6 + age); wr -= np.exp(-((ax - .008) / .0014) ** 2) * smooth(.022, .030, y) * smooth(.052, .040, y) * face * (.4 + age)
    mul([.80, .70, .68], np.clip(-wr, 0, 1) * .5)
    h = n4 * .26 + n3 * .16 + wr * 7 - np.clip(cav, 0, 1) * 1.0; pore = np.minimum(0, nz(S, 1.6 * k, seed + 7) + 1.3) * .8; h = h + pore
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .30; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .30; l = np.sqrt(dx * dx + dy * dy + 1); rough = .50 + .05 * n2 + .05 * n3 - .10 * g(0, .0, .03, .06) * face
    if creature is None: rough = rough - lip * .13
    Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=86, method=4)
    Image.fromarray((np.clip(np.dstack([-dx / l * .5 + .5, -dy / l * .5 + .5, rough]), 0, 1) * 255).astype(np.uint8)).resize((S // 2, S // 2), Image.LANCZOS).save(f'{OUT}/{name}.n.webp', quality=86, method=4)

def eye(name, iris='#3a2212', white='#e6ddd2', slit=False, glow=None, S=256):
    y, x = np.mgrid[0:S, 0:S] / S - .5; r = np.hypot(x, y); th = np.arctan2(y, x); rng = np.random.default_rng(4); R = .195  # iris radius in the map
    c = np.ones((S, S, 3)) * hx(white); vein = np.exp(-np.abs(nz(S, 5, 2)) * 14) * smooth(.24, .42, r); c *= 1 - vein[..., None] * [.08, .35, .35]; c *= (1 - .35 * smooth(.30, .5, r))[..., None]
    f = np.sin(th * 34 + np.sin(th * 13) * 2) * .5 + np.sin(th * 71) * .3; ic = hx(iris) * (1 + (.5 * f * smooth(.05, .12, r) + .9 * smooth(.155, .07, r))[..., None] * .6); m = smooth(R + .008, R - .008, r)[..., None]; ic *= (1 - .75 * smooth(R - .035, R, r))[..., None]; c = c * (1 - m) + ic * m
    pu = smooth(.076, .064, r if not slit else np.hypot(x * 3.6, y * .52)); c *= (1 - pu * .97)[..., None]
    Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=88)
