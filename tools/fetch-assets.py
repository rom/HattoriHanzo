#!/usr/bin/env python3
"""Downloads the CC0 surfaces and skies from polyhaven.com and packs them for
the web: web/tex/NAME.webp (colour), web/tex/NAME.n.webp (normal x, normal y,
roughness), web/sky/NAME.webp (background) and web/sky/NAME.bin (a small half
float map that lights the scene). The results are committed.

    pip install numpy opencv-python-headless pillow
    python3 tools/fetch-assets.py [name...]
"""
import json, os, sys, urllib.request
import numpy as np
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
TEX = {  # our name: (asset, size)
    'tatami': ('tatami_mat', 1024), 'stonewall': ('japanese_stone_wall', 1024), 'cedar': ('japanese_cedar_planks', 1024),
    'floor': ('hinoki_planks', 1024), 'darkwood': ('dark_wooden_planks', 1024), 'rooftile': ('grey_roof_tiles_02', 1024),
    'plaster': ('white_plaster_02', 512), 'forest': ('forest_leaves_02', 1024), 'grass': ('leafy_grass', 1024),
    'dry': ('withered_grass', 1024), 'path': ('stony_dirt_path', 1024), 'dirt': ('dirt_floor', 1024), 'gravel': ('gravel_floor_02', 1024),
    'snow': ('snow_02', 1024), 'rock': ('rock_face_03', 1024), 'sakurabark': ('sakura_bark', 512), 'pinebark': ('pine_bark', 512),
    'pebbles': ('ganges_river_pebbles', 1024), 'volcanic': ('dark_rock_02', 1024), 'thatch': ('reed_roof_03', 512),
    'paving': ('stone_pathway', 1024), 'moss': ('mossy_rock', 1024),
}
SKY = {  # name: (asset, exposure of the background)
    'day': ('kloofendal_48d_partly_cloudy_puresky', 0.8), 'sunset': ('belfast_sunset_puresky', 0.9), 'mist': ('kloofendal_misty_morning_puresky', 0.9),
    'overcast': ('kloofendal_overcast_puresky', 0.8), 'night': ('qwantani_night_puresky', 1.0), 'dusk': ('qwantani_dusk_2_puresky', 1.0),
    'golden': ('qwantani_late_afternoon_puresky', 0.7),
}
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'})).read()
def img(url, flag=cv2.IMREAD_COLOR):
    return cv2.imdecode(np.frombuffer(get(url), np.uint8), flag)
def texture(name, asset, size):
    f = json.loads(get('https://api.polyhaven.com/files/' + asset))
    res = '1k'
    dif, nor, rgh = (img(f[k][res]['jpg']['url']) for k in ('Diffuse', 'nor_gl', 'Rough'))
    if dif.shape[0] != size: dif, nor, rgh = (cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA) for a in (dif, nor, rgh))
    Image.fromarray(dif[..., ::-1]).save(f'{ROOT}/tex/{name}.webp', quality=82, method=6)
    pack = np.dstack([nor[..., 2], nor[..., 1], rgh[..., 0]])
    Image.fromarray(pack).save(f'{ROOT}/tex/{name}.n.webp', quality=84, method=6)
def sky(name, asset, exposure):
    f = json.loads(get('https://api.polyhaven.com/files/' + asset))
    h = img(f['hdri']['4k']['hdr']['url'], cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    lum = h.max(axis=2); y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(lum, (31, 31), 0)), lum.shape)
    u, v = x / h.shape[1], y / h.shape[0]
    # the sun is a light of its own in the game: keep it out of the small map
    soft = np.minimum(h, np.percentile(lum, 99.0) * 1.5)
    small = cv2.resize(soft, (256, 128), interpolation=cv2.INTER_AREA)
    rgba = np.dstack([small, np.ones(small.shape[:2], np.float32)]).astype(np.float16)
    open(f'{ROOT}/sky/{name}.bin', 'wb').write(rgba.tobytes())
    k = exposure / np.percentile(lum[: h.shape[0] // 2], 75)
    c = np.clip(h * k, 0, None); c = c * (1 + c / 9) / (1 + c)  # soft shoulder
    s = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 1e-6, 1), 1 / 2.4) - 0.055)
    Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)).save(f'{ROOT}/sky/{name}.webp', quality=80, method=6)
    return {'sun': [round(float(u), 4), round(float(v), 4)], 'mean': round(float(small.mean()), 4), 'color': [round(float(c), 3) for c in (h[y, x] / h[y, x].max())]}
want = sys.argv[1:]
for n, (a, s) in TEX.items():
    if (not want or n in want) and not (not want and os.path.exists(f'{ROOT}/tex/{n}.n.webp')): texture(n, a, s); print(n, flush=True)
meta = {}
p = f'{ROOT}/sky/sky.json'
if os.path.exists(p): meta = json.load(open(p))
for n, (a, e) in SKY.items():
    if (not want or n in want) and n not in meta: meta[n] = sky(n, a, e); print(n, meta[n], flush=True); json.dump(meta, open(p, 'w'), indent=1)
