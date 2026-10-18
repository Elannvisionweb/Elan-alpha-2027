"""
Convert a font (TTF/OTF/WOFF) into three.js typeface JSON so text can be
extruded with TextGeometry.   python scripts/make-typeface.py in.woff out.json [chars]
"""
import json
import sys

from fontTools.pens.basePen import decomposeQuadraticSegment
from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont

src, dst = sys.argv[1], sys.argv[2]
chars = sys.argv[3] if len(sys.argv) > 3 else 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?\'-'

font = TTFont(src)
gs = font.getGlyphSet()
cmap = font.getBestCmap()
upm = font['head'].unitsPerEm
hhea = font['hhea']


def fmt(v):
    return str(round(v))


glyphs = {}
for ch in chars:
    name = cmap.get(ord(ch))
    if not name:
        continue
    pen = RecordingPen()
    gs[name].draw(pen)
    out = []
    xs = []
    for op, pts in pen.value:
        if op == 'moveTo':
            (x, y), = pts
            out += ['m', fmt(x), fmt(y)]
            xs.append(x)
        elif op == 'lineTo':
            (x, y), = pts
            out += ['l', fmt(x), fmt(y)]
            xs.append(x)
        elif op == 'qCurveTo':
            # three.js 'q' order: end point first, then the control point
            for (cx, cy), (x, y) in decomposeQuadraticSegment(pts):
                out += ['q', fmt(x), fmt(y), fmt(cx), fmt(cy)]
                xs += [x, cx]
        elif op == 'curveTo':
            (c1x, c1y), (c2x, c2y), (x, y) = pts
            out += ['b', fmt(x), fmt(y), fmt(c1x), fmt(c1y), fmt(c2x), fmt(c2y)]
            xs += [x, c1x, c2x]
    adv = font['hmtx'][name][0]
    glyphs[ch] = {
        'ha': adv,
        'x_min': round(min(xs)) if xs else 0,
        'x_max': round(max(xs)) if xs else adv,
        'o': ' '.join(out),
    }

data = {
    'glyphs': glyphs,
    'familyName': font['name'].getDebugName(1),
    'ascender': hhea.ascent,
    'descender': hhea.descent,
    'underlinePosition': font['post'].underlinePosition,
    'underlineThickness': font['post'].underlineThickness,
    'boundingBox': {'yMin': font['head'].yMin, 'xMin': font['head'].xMin, 'yMax': font['head'].yMax, 'xMax': font['head'].xMax},
    'resolution': upm,
    'original_font_information': {'format': 0},
}
json.dump(data, open(dst, 'w'), separators=(',', ':'))
print(dst, len(glyphs), 'glyphs')
