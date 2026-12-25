#!/usr/bin/env python3
"""Bakes every person, creature, garment and weapon.
    MPFB_DATA=.../anny/data python3 tools/bake/cast.py [name...]
The base mesh comes from the PyPI package 'anny' (its data/mpfb2 folder is
CC0, from the MakeHuman community). Results go to web/models and web/tex."""
import os, sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from body import *
from forge import *
import wardrobe as w, props, skinpaint as sp
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'models')
PI = np.pi
AGE = lambda y, o, race='asian', sex='male': {f'macrodetails/{race}-{sex}-young': y, f'macrodetails/{race}-{sex}-old': o}
def build(muscle=.5, weight=0.0, old=0.0, sex='male'):
    d = AGE(1 - old, old, 'asian', sex)
    for age, a in (('young', 1 - old), ('old', old)):
        for mu, mw in (('maxmuscle', muscle), ('averagemuscle', 1 - muscle)):
            for we, ww in (('averageweight', 1 - abs(weight)), ('maxweight' if weight > 0 else 'minweight', abs(weight))):
                if a * mw * ww > 0: d[f'macrodetails/universal-{sex}-{age}-{mu}-{we}'] = a * mw * ww
    return d
STD = build(.6, 0)
_b = {}
def std():
    if 's' not in _b: _b['s'] = Body(STD, height=1.74); _b['s'].meta = {}; _b['f'] = w.Fit(_b['s'])
    return _b['s'], _b['f']
FACE = lambda **k: {{'jaw': 'chin/chin-jaw-drop-incr', 'chinw': 'chin/chin-width-incr', 'nose': 'nose/nose-scale-horiz-incr', 'hump': 'nose/nose-hump-incr', 'gaunt': 'cheek/l-cheek-volume-decr'}.get(a, a): v for a, v in k.items()}
HEADS = {
    'hanzo': dict(mix=build(.75, -.05, .12), face={'chin/chin-width-incr': .35, 'cheek/l-cheek-bones-incr': .5, 'cheek/r-cheek-bones-incr': .5, 'nose/nose-hump-incr': .3, 'chin/chin-prominent-incr': .3}, paint=dict(tone='#bf8c66', stubble=.55, age=.25, scar=[(.052, .030, .034, -.052, .0016)], seed=1), hair=('topknot', 1), beard=('goatee', 3)),
    'ronin': dict(mix=build(.7, -.45, .30), face={'cheek/l-cheek-volume-decr': .7, 'cheek/r-cheek-volume-decr': .7, 'nose/nose-scale-vert-incr': .3, 'chin/chin-height-incr': .3}, paint=dict(tone='#b47f58', stubble=1.0, age=.5, seed=2, red=1.0, scar=[(-.010, .045, -.045, -.030, .0015)]), hair=('wild', 2), beard=('full', 4)),
    'bandit': dict(mix=build(.8, .35, .15), face={'nose/nose-scale-horiz-incr': .6, 'chin/chin-width-incr': .7}, paint=dict(tone='#a97450', stubble=.9, age=.35, seed=5, red=1.0), hair=('bun', 6), beard=('goatee', 8)),
    'sensei': dict(mix=build(.35, -.2, .95), face={}, paint=dict(tone='#c79a78', stubble=.15, age=1.0, seed=3, brow_col='#cfc8bd'), hair=('bun', 3), beard=('long', 5)),
    'shogun': dict(mix=build(.5, .55, .40), face={'chin/chin-width-incr': .3}, paint=dict(tone='#cda27e', stubble=.35, age=.5, seed=4), hair=('topknot', 4), beard=('goatee', 6)),
    'emperor': dict(mix=build(.1, .05, 0), face={}, paint=dict(tone='#dcb898', stubble=0, age=0, seed=6, lips='#b05a50', red=.6, brows=.7), hair=('topknot', 5), beard=None),
    'tomoe': dict(mix=build(.45, -.1, 0, 'female'), face={}, paint=dict(tone='#d3a885', stubble=0, age=0, seed=7, lips='#b23c38', red=.7, brows=.75), hair=('long', 7), beard=None),
}
REST = {'eyeSquintLeft': .25, 'eyeSquintRight': .25, 'eyeBlinkLeft': .02, 'eyeBlinkRight': .02, 'browDownLeft': .25, 'browDownRight': .25}  # nobody stares
def head_body(name):
    """The standard body wearing another head."""
    b, _ = std(); s = HEADS[name]; o = Body({**s['mix'], **REST, **s['face']}, height=1.74 if 'female' not in str(s['mix']) else 1.70); h = Body(STD, height=1.74); d = b.P['neck'] - o.P['neck']; hy = b.P['neck'][1]; hd = np.linalg.norm(o.J['joint-head-2'] - o.P['neck']) ; k = np.linalg.norm(b.J['joint-head-2'] - b.P['neck']) / hd
    V2 = (o.V - o.P['neck']) * k + b.P['neck']; m = smooth(hy - .04, hy + .05, b.V[:, 1])[:, None]; far = (np.hypot(b.V[:, 0], b.V[:, 2]) < .22)[:, None]; m = m * far; h.V = b.V * (1 - m) + V2 * m
    for j in h.J: h.J[j] = h.V[list(h.c['groups'][j])].mean(0) if j in ('joint-l-eye', 'joint-r-eye', 'joint-mouth') else b.J[j]
    h.P = b.P; h.W = b.W; h.N = h._normals(); h.tree = cKDTree(h.V[h.body_ids]); h.meta = {'sex': 'female' if 'female' in str(s['mix']) else 'male'}; return h

def M(b, lod=1.0): m = _lod(Mesh(b.bones), lod); m.body = b if hasattr(b, 'V') else None; return m
def _lod(m, l): m.lod = l; return m
def finish(name, m, b=None, meta=None, ao=True):
    d = m.merged()
    if m.lod < .5: d = lighter(d)
    if ao: bake_ao(d)
    return save(f'{ROOT}/{name}.bin', d, None if b is None else [[n, b.parent[n], b.P[n].round(5).tolist()] for n in b.bones], meta)

def lighter(d): return {k: thin(v, .16 if k == 'skin' else .5 if k == 'eye' else 1 if len(v['tri']) < 1500 else .6) if k != 'uber' or len(v['tri']) >= 1500 else v for k, v in d.items()}

ITEMS = {  # garments on the standard body
    'do': lambda m, b, F: (w.cuirass(m, b, F), w.tassets(m, b, F)), 'do_ashigaru': lambda m, b, F: (w.cuirass(m, b, F, laced=False, n=5, emblem='tomoe'), w.tassets(m, b, F, 4, laced=False, length=.27)),
    'do_shogun': lambda m, b, F: (w.cuirass(m, b, F, n=8, emblem='aoi'), w.tassets(m, b, F, 6, length=.37)),
    'sode': lambda m, b, F: w.sode(m, b, F), 'sode_small': lambda m, b, F: w.sode(m, b, F, 5, .17, .20), 'kote': lambda m, b, F: w.kote(m, b, F), 'kote_light': lambda m, b, F: w.kote(m, b, F, layer='plain', mail=False), 'haidate': lambda m, b, F: w.haidate(m, b, F), 'suneate': lambda m, b, F: w.suneate(m, b, F),
    'kabuto': lambda m, b, F: w.kabuto(m, b, 'hoshi'), 'kabuto_suji': lambda m, b, F: w.kabuto(m, b, 'suji', 4, flare=.8), 'jingasa': lambda m, b, F: w.kabuto(m, b, 'jingasa'),
    **{f'crest_{k}': (lambda k: lambda m, b, F: w.maedate(m, b, k))(k) for k in ('crescent', 'kuwagata', 'antlers', 'horns', 'sun')},
    'menpo': lambda m, b, F: w.menpo(m, b), 'hanbo': lambda m, b, F: w.menpo(m, b, nose=False, whiskers=None, fierce=.5),
    'kimono': lambda m, b, F: (w.kimono(m, b, F), w.obi(m, b, F)), 'kimono_wide': lambda m, b, F: (w.kimono(m, b, F, layer='karakusa', sleeves='wide', neck_y=1.30, off=.018), w.obi(m, b, F)), 'kimono_tied': lambda m, b, F: (w.kimono(m, b, F, layer='hemp', sleeves='tied'), w.obi(m, b, F)), 'gi': lambda m, b, F: (w.kimono(m, b, F, sleeves='short', layer='hemp', collar='cloth', neck_y=1.10), w.obi(m, b, F, h=.045, knot='front', col='lacquer')),
    'ninja_top': lambda m, b, F: (w.kimono(m, b, F, layer='hemp', sleeves='tight', collar='cloth', under='steel', tight=True, neck_y=1.24), w.obi(m, b, F, col='cloth2'), w.wraps(m, b, F)), 'under': lambda m, b, F: w.kimono(m, b, F, layer='plain', off=.010, sleeves='none', neck_y=1.36, tight=True),
    'hakama': lambda m, b, F: w.hakama(m, b, F), 'hakama_fine': lambda m, b, F: w.hakama(m, b, F, layer='asanoha'), 'kobakama': lambda m, b, F: w.hakama(m, b, F, layer='karakusa', gather=True), 'monpe': lambda m, b, F: w.hakama(m, b, F, layer='hemp', gather=True), 'robe': lambda m, b, F: w.robe(m, b, F), 'robe_train': lambda m, b, F: w.robe(m, b, F, train=True),
    'tabi': lambda m, b, F: w.tabi(m, b, F), 'straw_hat': lambda m, b, F: w.straw_hat(m, b), 'headband': lambda m, b, F: w.headband(m, b), 'ninja_hood': lambda m, b, F: w.ninja_hood(m, b), 'cape': lambda m, b, F: w.cape(m, b, F), 'cloak': lambda m, b, F: w.cape(m, b, F, 'hemp', 'cloth', length=1.0), 'kataginu': lambda m, b, F: w.kataginu(m, b, F), 'court_hat': lambda m, b, F: w.court_hat(m, b), 'eboshi': lambda m, b, F: w.eboshi(m, b), 'banner': lambda m, b, F: w.banner(m, b, F), 'beads': lambda m, b, F: w.beads(m, b, F),
    'wings': lambda m, b, F: __import__('creatures').wings(m, b, F), 'leggings': lambda m, b, F: w.wraps(m, b, F, arms=False),
    'hands': lambda m, b, F: w.skin(m, b, 'hands'), 'feet': lambda m, b, F: w.skin(m, b, 'feet'), 'arms': lambda m, b, F: w.skin(m, b, 'arms'), 'body': lambda m, b, F: w.skin(m, b, 'body'),
}
def item(name):
    b, F = std(); r = {}
    for suf, l in (('', 1.0), ('.lo', .34)):
        m = M(b, l); ITEMS[name](m, b, F); r[suf] = finish(name + suf, m)
    return name, r
def head(name):
    b = head_body(name); s = HEADS[name]; r = {}
    for suf, l in (('', 1.0), ('.lo', .34)):
        m = M(b, l); w.skin(m, b, 'head', morph=not suf); w.hair(m, b, *s['hair']) 
        if s['beard']: w.beard(m, b, *s['beard'])
        r[suf] = finish('head_' + name + suf, m)
        if name in ('hanzo', 'bandit', 'ronin', 'shogun', 'emperor'):  # only a cap of hair, for helmets and hats
            m = M(b, l); w.skin(m, b, 'head', morph=not suf); w.hair(m, b, 'cap', 1)
            if s['beard']: w.beard(m, b, *s['beard'])
            finish(f'head_{name}_bald' + suf, m)
    sp.paint(b, 'skin_' + name, 1024 if name in ('bandit',) else 2048, **s['paint']); return name, r
def prop(name):
    r = {}
    for suf, l in (('', 1.0), ('.lo', .4)): m = _lod(Mesh(['root']), l); props.ALL[name](m); r[suf] = finish('p_' + name + suf, m, ao=False)
    return name, r
def skeleton():
    b, _ = std(); finish('human', _tiny(b), b); return 'human', {}
def _tiny(b): m = Mesh(b.bones); m.add(np.eye(3) * .001, [[0, 1, 2]], np.zeros((3, 2)), 'plain', 'skin', None, 'root'); return m
def eyes():
    sp.eye('eye'); sp.eye('eye_oni', '#d8a010', '#e8c890'); sp.eye('eye_dragon', '#e07808', '#c89018', slit=True); return 'eyes', {}
def run(t):
    k, n = t; import time; t0 = time.time()
    try: return (k, n, globals()[k](*([n] if n else [])), round(time.time() - t0, 1))
    except Exception as e: import traceback; return (k, n, ' | '.join(traceback.format_exc(limit=-2).split('\n')[-6:]), 0)
if __name__ == '__main__':
    want = sys.argv[1:]; jobs = [('skeleton', None), ('eyes', None)] + [('head', n) for n in HEADS] + [('item', n) for n in ITEMS] + [('prop', n) for n in props.ALL]
    try:
        import creatures; sys.modules.setdefault('cast', sys.modules['__main__']); globals()['creature'] = creatures.bake; jobs += [('creature', n) for n in creatures.ALL]
    except ImportError: pass
    if want: jobs = [j for j in jobs if (j[1] or j[0]) in want or j[0] in want]
    os.makedirs(ROOT, exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(run, jobs): print(*r, flush=True)
