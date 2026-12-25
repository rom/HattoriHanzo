#!/usr/bin/env python3
"""The Japanese characters the game shows, and no others, as two small fonts.
Needs fonttools and brotli:  python3 tools/kanji.py  (after tools/vendor.sh)"""
import glob, os, re
from fontTools import subset, merge
from fontTools.ttLib import TTFont
here = os.path.dirname(os.path.abspath(__file__)); web = os.path.join(here, '..', 'web')
text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(web + '/js/**/*.js', recursive=True) + [web + '/index.html'])
want = {ord(c) for c in text if '\u3000' <= c <= '\u9fff'}
for family, weight, out in (('yuji-boku', '400', 'kanji-brush'), ('shippori-mincho', '700', 'kanji-mincho')):
    parts, seen = [], set()
    for f in sorted(glob.glob(f'{here}/node_modules/@fontsource/{family}/files/{family}-*-{weight}-normal.woff2')):
        if not re.search(r'-\d+-' + weight, f): continue
        font = TTFont(f); have = (want & set(font.getBestCmap())) - seen
        if not have: continue
        o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.drop_tables += ['vhea', 'vmtx', 'VORG', 'BASE', 'GPOS', 'GSUB', 'GDEF']
        s = subset.Subsetter(o); s.populate(unicodes=have); s.subset(font); font.flavor = None; p = f'/tmp/_{family}{len(parts)}.ttf'; font.save(p); parts.append(p); seen |= have
    m = merge.Merger().merge(parts); m.flavor = 'woff2'; m.save(f'{web}/fonts/{out}.woff2')
    for p in parts: os.remove(p)
    print(out, len(seen), 'characters, missing:', ''.join(map(chr, want - seen)) or 'none')
