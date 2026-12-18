"""
Builds src/three/art/title.json, the outlines the 3D marquee (src/three/TitleSign.tsx) extrudes,
straight from the fest's lettering font (Honey Star), so the sign is the font's own smooth curves
rather than a trace of a pixel image.

    python scripts/build-title-sign.py [path/to/honeystar-regular.ttf]

Output: { aspect, letters: [{ outer, holes, island }] } in sign units: the whole name's height is 1,
x runs 0..aspect. Letters come in reading order without spaces (E L A N & N V I S I O N), so the
ampersand stays letter 4, the one TitleSign hangs from a single chain. A glyph made of more than one
solid piece (the diamond in O, a spur on E) keeps its main shape in place and adds the rest at the
end of the list with island: true: they are extruded and lit like any letter but hang from nothing.
"""
import json
import sys
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

TEXT = 'ELAN & NVISION'
FONT = Path(sys.argv[1] if len(sys.argv) > 1 else Path.home() / 'Downloads/Honey Star font/honeystar-regular.ttf')
OUT = Path(__file__).resolve().parent.parent / 'src/three/art/title.json'
TRACKING = 40  # extra space between letters, font units
SPACE = 230  # a word gap, font units
CURVE_STEPS = 12  # segments per curve: smooth at the sign's size


class FlattenPen(BasePen):
    """Collects every contour as a polyline, curves sampled into short straight runs."""

    def __init__(self, glyphset, dx):
        super().__init__(glyphset)
        self.dx = dx
        self.contours = []
        self.cur = []

    def _moveTo(self, p):
        self.cur = [self._pt(p)]

    def _lineTo(self, p):
        self.cur.append(self._pt(p))

    def _curveToOne(self, p1, p2, p3):
        p0 = self._getCurrentPoint()
        for i in range(1, CURVE_STEPS + 1):
            t = i / CURVE_STEPS
            u = 1 - t
            x = u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0]
            y = u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]
            self.cur.append(self._pt((x, y)))

    def _qCurveToOne(self, p1, p2):
        p0 = self._getCurrentPoint()
        for i in range(1, CURVE_STEPS + 1):
            t = i / CURVE_STEPS
            u = 1 - t
            self.cur.append(self._pt((u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1])))

    def _closePath(self):
        pts = [p for i, p in enumerate(self.cur) if i == 0 or p != self.cur[i - 1]]
        if len(pts) > 2 and pts[0] == pts[-1]:
            pts.pop()
        if len(pts) > 2:
            self.contours.append(pts)
        self.cur = []

    _endPath = _closePath

    def _pt(self, p):
        return (p[0] + self.dx, p[1])


def area(poly):
    return sum(poly[i][0] * poly[i - 1][1] - poly[i - 1][0] * poly[i][1] for i in range(len(poly))) / 2


def inside(pt, poly):
    x, y = pt
    hit = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            hit = not hit
    return hit


def pieces(contours):
    """Even nesting depth is solid, odd is a hole; each hole belongs to the smallest solid around it."""
    depth = [sum(1 for j, o in enumerate(contours) if j != i and inside(c[0], o)) for i, c in enumerate(contours)]
    solids = [i for i, d in enumerate(depth) if d % 2 == 0]
    out = {i: [] for i in solids}
    for i, d in enumerate(depth):
        if d % 2:
            around = [s for s in solids if inside(contours[i][0], contours[s])]
            if around:
                out[min(around, key=lambda s: abs(area(contours[s])))].append(i)
    # the biggest solid is the letter itself
    order = sorted(solids, key=lambda s: -abs(area(contours[s])))
    return [(contours[s], [contours[h] for h in out[s]]) for s in order]


font = TTFont(FONT)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()

pen_x = 0
raw = []  # (main piece, extra pieces) per letter
for ch in TEXT:
    if ch == ' ':
        pen_x += SPACE
        continue
    name = cmap[ord(ch)]
    pen = FlattenPen(glyphs, pen_x)
    glyphs[name].draw(pen)
    parts = pieces(pen.contours)
    raw.append((parts[0], parts[1:]))
    pen_x += glyphs[name].width + TRACKING
pen_x -= TRACKING

allpts = [p for (main, extra) in raw for (o, hs) in [main, *extra] for c in [o, *hs] for p in c]
x0 = min(p[0] for p in allpts)
x1 = max(p[0] for p in allpts)
y0 = min(p[1] for p in allpts)
y1 = max(p[1] for p in allpts)
H = y1 - y0


def norm(c):
    return [[round((p[0] - x0) / H, 4), round((p[1] - y0) / H, 4)] for p in c]


letters = [{'outer': norm(o), 'holes': [norm(h) for h in hs], 'island': False} for ((o, hs), _) in raw]
letters += [{'outer': norm(o), 'holes': [norm(h) for h in hs], 'island': True} for (_, extra) in raw for (o, hs) in extra]
OUT.write_text(json.dumps({'aspect': round((x1 - x0) / H, 4), 'letters': letters}, separators=(',', ':')))
print(f'{OUT.name}: aspect {(x1 - x0) / H:.3f}, {sum(1 for l in letters if not l["island"])} letters + {sum(1 for l in letters if l["island"])} islands, '
      f'{sum(len(l["outer"]) + sum(len(h) for h in l["holes"]) for l in letters)} points')
