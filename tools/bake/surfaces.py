#!/usr/bin/env python3
"""Paints the 20 detail surfaces used by every character: web/tex/surfN.webp
(normal x, normal y, roughness) and web/tex/surfC.webp (pattern mask, shade,
metal). Each is a 4 x 5 atlas of seamless 512 px tiles, in the order of
forge.L."""
import os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
S = 512; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'tex')
y, x = np.mgrid[0:S, 0:S] / S; rng = np.random.default_rng(7); PI = np.pi
def blur(a, s): return gaussian_filter(a, s, mode='wrap')
def noise(scale, seed=0, aspect=(1, 1)):
    a = np.random.default_rng(seed).standard_normal((S, S)); a = gaussian_filter(a, (scale * aspect[0], scale * aspect[1]), mode='wrap'); return a / a.std()
def smooth(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fr(v): return v - np.floor(v)
tiles = {}
def tile(name, h, rough, mask=0.0, shade=1.0, metal=0.0, depth=6.0):
    """h: height in pixels."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    k = depth / 6.0; nx, ny = -dx * k, dy * k; l = np.sqrt(nx * nx + ny * ny + 1)
    full = lambda v: np.broadcast_to(np.asarray(v, float), (S, S))
    n = np.dstack([nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5, full(rough)]); c = np.dstack([full(mask), full(shade), full(metal)])
    tiles[name] = (n, c)

def weave(n, amp=1.6):
    a, b = fr(x * n), fr(y * n); over = (np.floor(x * n) + np.floor(y * n)) % 2
    h1 = np.sin(a * PI) ** 0.7 * (0.55 + 0.45 * np.sin(b * PI)); h2 = np.sin(b * PI) ** 0.7 * (0.55 + 0.45 * np.sin(a * PI))
    return np.where(over > 0, h1, h2) * amp
thread = noise(1.2, 1, (1, 6)) + noise(1.2, 2, (6, 1))
W = weave(64); slub = noise(30, 3)
tile('plain', W + thread * 0.15, 0.86 + 0.03 * thread, 0, np.clip(0.86 + 0.09 * W / 1.6 + 0.02 * thread + 0.02 * slub, 0, 1))
hw = weave(40, 2.6); tile('hemp', hw + thread * 0.5, 0.95, np.clip(0.5 + noise(3, 5, (1, 8)) * 0.18, 0, 1), np.clip(0.78 + hw / 2.6 * 0.18 + thread * 0.035, 0, 1))

def lines(d, w, s=0.0025): return 1 - smooth(w - s, w + s, d)
def brocade(name, m, sheen=0.42):
    m = np.clip(m, 0, 1); sat = np.sin((x + y) * 128 * PI) * 0.35
    raised = blur(m, 1.2) * 2.4; stitch = np.sin((x - y) * 160 * PI) * 0.7 * m
    tile(name, W * 0.5 * (1 - m) + raised + stitch + sat * 0.3, 0.74 - m * (0.74 - sheen), m, np.clip(0.88 + 0.05 * W + m * 0.08 + stitch * 0.05, 0, 1), m * 0.55)
# hemp leaf (asanoha): six-pointed stars of triangles
def asanoha():
    m = np.zeros((S, S)); gx, gy = 4, 4 / np.sqrt(3) * 1.0; gy = 2
    u, v = x * 4, y * 2 * np.sqrt(3) * (2 / np.sqrt(3)) ;
    # draw segments on a triangular lattice with supersampled distance
    pts = []; a = 0.25; H = 0.25  # lattice squeezed to tile exactly
    segs = []
    for j in range(-1, 6):
        for i in range(-1, 6):
            cx, cy = (i + (j % 2) * 0.5) * a, j * H
            nb = [(a, 0), (a / 2, H), (-a / 2, H)]
            for dx, dy in nb: segs.append((cx, cy, cx + dx, cy + dy))
            for (dx1, dy1), (dx2, dy2) in (((a, 0), (a / 2, H)), ((a / 2, H), (-a / 2, H))):
                gxx, gyy = cx + (dx1 + dx2) / 3, cy + (dy1 + dy2) / 3
                for ex, ey in ((cx, cy), (cx + dx1, cy + dy1), (cx + dx2, cy + dy2)): segs.append((gxx, gyy, ex, ey))
    d = np.full((S, S), 9.0)
    for x0, y0, x1, y1 in segs:
        vx, vy = x1 - x0, y1 - y0; t = np.clip(((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy), 0, 1); d = np.minimum(d, np.hypot(x - x0 - t * vx, y - y0 - t * vy))
    return lines(d, 0.0065)
brocade('asanoha', asanoha())
def seigaiha():
    n = 4; m = np.zeros((S, S)); done = np.zeros((S, S), bool); r = 1 / n / 2 * 1.0
    for j in range(2 * n * 2 + 2, -4, -1):
        cy = j * r / 2
        for i in range(-1, n + 2):
            cx = (i + (j % 2) * 0.5) / n; d = np.hypot(x - cx, (y - cy) * 1.0); inside = (d < r) & ~done & (y <= cy + 1e-9)
            ring = np.maximum.reduce([lines(np.abs(d - r * k), 0.006) for k in (0.93, 0.62, 0.32)]); m[inside] = ring[inside]; done |= inside
    return m
brocade('seigaiha', seigaiha())
def karakusa():
    m = np.zeros((S, S))
    def disc(cx, cy, fn):
        nonlocal m
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                dx, dy = x - cx - ox, y - cy - oy; m = np.maximum(m, fn(np.hypot(dx, dy), np.arctan2(dy, dx)))
    def flower(r, th):  # chrysanthemum
        pet = 0.085 * (0.72 + 0.28 * np.abs(np.cos(th * 8))); a = lines(np.abs(r - pet), 0.005) + lines(np.abs(np.sin(th * 8)) * r, 0.004) * (r < 0.075) * (r > 0.026) + lines(np.abs(r - 0.024), 0.005) + lines(r, 0.012); return np.clip(a, 0, 1)
    def spiral(sg, ph): return lambda r, th: lines(np.abs(fr((th * sg + ph) / (2 * PI) - r * 9) - 0.5) / 9, 0.0075) * (r < 0.115) * (r > 0.01)
    def leaf(r, th): return lines(np.abs(r - 0.04 * np.abs(np.cos(th * 1.5)) ** 0.5), 0.02) * (r < 0.045)
    disc(0.25, 0.25, flower); disc(0.75, 0.75, flower); disc(0.72, 0.24, spiral(1, 0.4)); disc(0.27, 0.74, spiral(-1, 2.4)); disc(0.5, 0.5, leaf); disc(0.0, 0.5, leaf); disc(0.5, 0.0, leaf); disc(0.0, 0.0, leaf)
    return m
brocade('karakusa', karakusa())

peel = noise(9, 11) * 0.10; scr = np.maximum(0, noise(0.8, 12, (1, 26)) - 2.3) + np.maximum(0, noise(0.8, 13, (22, 1)) - 2.5)
dust = np.clip(noise(24, 14) * 0.5 + noise(5, 15) * 0.4, -1, 2)
tile('lacquer', peel - scr * 0.5, np.clip(0.27 + 0.07 * dust + scr * 0.25, 0.12, 1), np.clip(scr * 0.35, 0, 0.5), np.clip(0.93 + 0.05 * dust, 0, 1), 0.12)

def lace():
    n = 8; u = fr(x * n); band = smooth(0.10, 0.2, u) * smooth(0.90, 0.8, u)  # one cord per 1/8 tile
    v = y  # 0 at the top of the lame
    cover = smooth(0.0, 0.02, v) * (1 - smooth(0.70, 0.74, v)); cord = band * cover
    k = 11; ang = fr(v * k + np.abs(u - 0.5) * 1.5); braid = np.sin(ang * PI) ** 0.6
    hc = (np.sqrt(np.clip(1 - ((u - 0.5) / 0.42) ** 2, 0, 1)) * 5 + braid * 2.2) * cord
    # plate with scalloped scale heads and rivet holes
    s = fr(x * n * 2); edge = 0.90 + 0.07 * np.sqrt(np.clip(1 - ((s - 0.5) * 2) ** 2, 0, 1)); hp = np.sin(s * PI) ** 0.5 * 2.0 * smooth(0.0, 0.1, v)
    hole = lines(np.hypot((fr(x * n) - 0.5) / n, v - 0.80), 0.010, 0.004); hp = hp - hole * 3
    cross = lines(np.abs(v - 0.80 - (np.abs(fr(x * n + 0.5) - 0.5) - 0.25) * 0.09), 0.013, 0.004) * (np.abs(v - 0.8) < 0.05)
    h = np.where(cord > 0.3, hc + 2, hp + cross * 3); m = np.maximum(cord, cross)
    sh = np.where(m > 0.4, 0.72 + 0.28 * braid * np.clip(1 - np.abs(u - 0.5) * 1.1, 0, 1), 0.92 - hole * 0.6) * (1 - 0.45 * smooth(0.12, 0.0, v)) * (1 - 0.35 * smooth(0.68, 0.76, v) * smooth(0.82, 0.76, v))
    tile('lace', blur(h, 0.7), np.where(m > 0.4, 0.62, 0.27), np.clip(m, 0, 1), np.clip(sh, 0, 1), 0.0, 5)
lace()
cr = np.abs(noise(6, 21)); tile('leather', -np.exp(-cr * 9) * 1.6 + noise(2, 22) * 0.25, 0.58 + 0.08 * noise(8, 23), 0, np.clip(0.9 - np.exp(-cr * 9) * 0.25 + 0.05 * noise(20, 24), 0, 1))
def mail():
    n = 12; m = np.zeros((S, S)); h = np.zeros((S, S))
    for ox, oy, sq in ((0, 0, 1), (0.5, 0.5, 1)):
        a, b = fr(x * n + ox) - 0.5, fr(y * n + oy) - 0.5; r = np.hypot(a, b); ring = np.exp(-((r - 0.36) / 0.085) ** 2); h = np.maximum(h, ring * (4.5 + a * 3 * (1 if ox else -1))); m = np.maximum(m, smooth(0.35, 0.6, ring))
    tile('mail', h + W * 0.3, np.where(m > 0.5, 0.42, 0.95), m, np.clip(0.30 + m * 0.6 + W * 0.05, 0, 1), m * 0.9, 5)
mail()
br = noise(0.7, 31, (0.8, 40)); tile('steel', br * 0.10 + noise(14, 32) * 0.25, np.clip(0.30 + br * 0.045 + np.maximum(0, noise(10, 33)) * 0.10, 0.1, 1), np.clip(np.maximum(0, noise(12, 34) - 1.2) * 0.5, 0, 1), np.clip(0.95 + br * 0.02 - np.maximum(0, noise(7, 35) - 1.0) * 0.12, 0, 1), 1.0)
def straw():
    n = 16; a = fr(x * n + 0.5 * np.floor(y * 8) % 1); st = noise(0.7, 41, (22, 0.7)); b = fr(y * 8)
    h = np.sin(a * PI) ** 0.6 * 4 + st * 0.55; bind = lines(np.abs(b - 0.5), 0.07, 0.03); h = h * (1 - bind * 0.7) + bind * 3
    tile('straw', h, 0.82, np.clip(bind * 0.8, 0, 1), np.clip(0.70 + np.sin(a * PI) * 0.22 + st * 0.07, 0, 1))
straw()
g = noise(2.0, 51, (90, 1.1)); g2 = noise(12, 52, (6, 1)); ringy = np.sin((x + 0.03 * g2) * 2 * PI * 9) * 0.5 + 0.5
tile('wood', g * 0.35, 0.55 + 0.06 * g, np.clip(ringy ** 3 * 0.5 + g * 0.08, 0, 1), np.clip(0.88 + 0.06 * g, 0, 1))
def wrap():
    # flat silk braid crossing over ray skin
    n = 4; u, v = x * 2, y * n; a = fr(u + v), 0; d1 = np.abs(fr(x + y * n / 1.0) - 0.5); d2 = np.abs(fr(x - y * n / 1.0) - 0.5)
    b1, b2 = smooth(0.30, 0.27, d1), smooth(0.30, 0.27, d2); top = (np.floor(x * 2 + 0.5) + 0) % 2
    m = np.maximum(b1, b2); br = np.sin((x + y * n) * 2 * PI * 18) * 0.5; br2 = np.sin((x - y * n) * 2 * PI * 18) * 0.5
    h1 = b1 * (4 + br - (d1 / 0.3) ** 4 * 2); h2 = b2 * (4 + br2 - (d2 / 0.3) ** 4 * 2); h = np.maximum(h1 + top * 1.5 * b1, h2 + (1 - top) * 1.5 * b2)
    ray = 0; k = 40; r = np.hypot(fr(x * k + 0.5 * (np.floor(y * k) % 2)) - 0.5, fr(y * k) - 0.5); ray = np.sqrt(np.clip(0.2 - r * r, 0, 1)) * 3
    tile('wrap', np.where(m > 0.5, h, ray), np.where(m > 0.5, 0.75, 0.4), m, np.clip(np.where(m > 0.5, 0.75 + 0.2 * np.clip(h / 6, 0, 1), 0.65 + ray * 0.3), 0, 1))
wrap()
def scales():
    n = 8; H = np.zeros((S, S)); SH = np.zeros((S, S)); done = np.zeros((S, S), bool); R = 0.62 / n; M = np.zeros((S, S))
    for j in range(2 * n + 3, -3, -1):
        cy = j / (2 * n)
        for i in range(-1, n + 2):
            cx = (i + (j % 2) * 0.5) / n; dx, dy = (x - cx) * 1.05, y - cy; d = np.hypot(dx, np.where(dy > 0, dy * 0.95, dy * 1.2)); ins = (d < R) & ~done
            t = d / R; rad = np.cos(np.arctan2(dx, dy + R * 0.9) * 26) * 0.25
            H[ins] = ((1 - t ** 3) * 5 + (dy / R) * 3.0 + rad * (1 - t))[ins]; SH[ins] = (0.62 + 0.38 * np.sqrt(np.clip(1 - t ** 4, 0, 1)) * (0.75 + 0.25 * dy / R))[ins]; M[ins] = smooth(0.55, 0.97, t)[ins]; done |= ins
    tile('scales', blur(H, 0.6), 0.34 + 0.25 * M, M, np.clip(SH, 0, 1), 0.18, 5)
scales()
tile('bone', noise(1.5, 61, (24, 1.2)) * 0.45 - np.exp(-np.abs(noise(9, 62)) * 14) * 1.5, 0.55, np.clip(np.maximum(0, noise(16, 63)) * 0.4 + np.exp(-np.abs(noise(9, 62)) * 14) * 0.5, 0, 1), np.clip(0.92 + noise(1.5, 61, (24, 1.2)) * 0.04, 0, 1))
hs = noise(0.75, 71, (70, 0.75)); hb = noise(4, 72, (90, 1)); tile('hair', hs * 0.9 + hb * 1.8, np.clip(0.42 + 0.06 * hs, 0, 1), np.clip(0.3 + hs * 0.22 + hb * 0.1, 0, 1), np.clip(0.72 + 0.16 * hb + 0.09 * hs, 0, 1))
def hide():
    p = rng.random((420, 2)); from scipy.spatial import cKDTree
    q = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); d, _ = cKDTree(q).query(np.stack([x.ravel(), y.ravel()], 1), k=2); f = (d[:, 1] - d[:, 0]).reshape(S, S); c = smooth(0.0, 0.016, f)
    tile('hide', c * 2.4 + noise(1.3, 81) * 0.25 + noise(20, 82) * 0.8, 0.52 + 0.1 * (1 - c), np.clip(0.5 + noise(26, 83) * 0.3, 0, 1), np.clip(0.80 + 0.2 * c, 0, 1))
hide()
w = noise(18, 91) * 0.09 + noise(6, 92) * 0.02; stripe = smooth(0.30, 0.55, np.sin((y * 5 + w * 2.2 + 0.10 * np.sin(x * 4 * PI)) * 2 * PI) * 0.7 + noise(30, 93) * 0.22); fur = noise(0.75, 94, (7, 0.75))
tile('tiger', fur * 1.0, 0.9, np.clip(stripe + fur * 0.1, 0, 1), np.clip(0.85 + fur * 0.07, 0, 1))
wav = 0.36 + 0.035 * np.sin(x * 2 * PI * 5) + 0.02 * np.sin(x * 2 * PI * 13 + 1) + 0.012 * noise(5, 95)  # temper line; v = 0 at the edge
ham = smooth(wav + 0.05, wav - 0.02, y); hada = noise(1.4, 96, (1.2, 30)); ridge = lines(np.abs(y - 0.66), 0.010, 0.006)
tile('blade', ridge * 0.6 + hada * 0.02, np.clip(0.13 + ham * 0.20 + hada * 0.012, 0, 1), ham, np.clip(0.80 + ham * 0.2 + hada * 0.015, 0, 1), 1.0)
barb = np.abs(x - 0.5); fb = np.sin((y * 34 + barb * 24) * 2 * PI); tile('feather', fb * 1.0 + lines(barb, 0.02, 0.01) * 5, 0.6, np.clip(lines(barb, 0.018, 0.01) + smooth(0.3, 0.0, y) * 0.8, 0, 1), np.clip(0.8 + fb * 0.09, 0, 1))

from forge import L
names = sorted(L, key=L.get); A = np.zeros((5 * S, 4 * S, 3)); B = A.copy()
for i, n in enumerate(names):
    r, c = divmod(i, 4); A[r * S:(r + 1) * S, c * S:(c + 1) * S], B[r * S:(r + 1) * S, c * S:(c + 1) * S] = tiles[n]
for a, f in ((A, 'surfN'), (B, 'surfC')): Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{f}.webp', quality=88, method=4)
if len(sys.argv) > 1: Image.fromarray((np.clip(np.concatenate([A, B], 1), 0, 1) * 255).astype(np.uint8)).resize((2048, 1280)).save(sys.argv[1])
