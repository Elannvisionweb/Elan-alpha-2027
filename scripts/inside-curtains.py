"""Prints the side illustrations of the key art (design-refs/inside-layers/side.png) onto six velvet curtain
panels, as one atlas: public/assets/inside/curtains.webp (3 columns x 2 rows, each panel 768 x 1366).
Each panel: wine velvet with a woven nap, a gold-bordered arch holding one character, a valance band at the top
and a tasselled fringe at the bottom. The curtain's folds and sway are added in the shader (PrintedCurtains.tsx).
    python scripts/inside-curtains.py
"""
import math, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops

SRC = 'design-refs/inside-layers/side.png'
OUT = 'public/assets/inside/curtains.webp'
CW, CH = 768, 1366
S = 4096 / 1244
# crops, in the 1244-wide preview's pixels (x0, y0, x1, y1)
PANELS = [
    ('monkeyL', (0, 220, 230, 600)),
    ('elephant', (110, 150, 440, 430)),
    ('bear', (880, 0, 1070, 180)),
    ('jester', (820, 160, 1050, 500)),
    ('acro', (300, 180, 430, 330)),
    ('monkeyR', (1040, 240, 1244, 620)),
]
VELVET = (58, 8, 16)
GOLD = (196, 150, 72)
GOLD_D = (110, 72, 26)

random.seed(7)
src = Image.open(SRC).convert('RGBA')


def velvet():
    """deep wine, darker at the edges, with a vertical nap and a fine random tooth"""
    base = Image.new('RGB', (CW, CH), VELVET)
    px = base.load()
    for y in range(CH):
        for x in range(0, CW):
            e = abs(x / CW - 0.5) * 2
            nap = 0.92 + 0.08 * math.sin(x * 0.9 + math.sin(y * 0.01) * 3) + random.uniform(-0.05, 0.05)
            k = nap * (1.0 - 0.35 * e ** 2) * (0.9 + 0.1 * (y / CH))
            r, g, b = VELVET
            px[x, y] = (int(r * k), int(g * k), int(b * k))
    return base


def arch_mask(x0, y0, x1, y1):
    m = Image.new('L', (CW, CH), 0)
    d = ImageDraw.Draw(m)
    r = (x1 - x0) / 2
    d.rectangle((x0, y0 + r, x1, y1), fill=255)
    d.ellipse((x0, y0, x1, y0 + 2 * r), fill=255)
    return m


def panel(box):
    img = velvet()
    # the arch the character stands in
    ax0, ay0, ax1, ay1 = 70, 170, CW - 70, CH - 230
    mask = arch_mask(ax0, ay0, ax1, ay1)
    crop = src.crop(tuple(int(v * S) for v in box))
    # inside the arch: a darker ground with the art's own red and teal brushwork, the character fitted to it
    ground = Image.new('RGBA', (CW, CH), (34, 6, 12, 255))
    aw, ah = ax1 - ax0, ay1 - ay0
    k = min(aw * 1.02 / crop.width, ah * 0.98 / crop.height)
    art = crop.resize((int(crop.width * k), int(crop.height * k)), Image.LANCZOS)
    # feather the crop's own edges, so no rectangle shows inside the arch
    f = Image.new('L', art.size, 0)
    e = max(24, int(min(art.size) * 0.09))
    ImageDraw.Draw(f).rectangle((e, e, art.width - e, art.height - e), fill=255)
    f = f.filter(ImageFilter.GaussianBlur(e * 0.6))
    art.putalpha(ImageChops.multiply(art.getchannel('A'), f))
    ground.alpha_composite(art, (ax0 + (aw - art.width) // 2, ay0 + (ah - art.height) // 2 + int(ah * 0.02)))
    # a soft glow from below, as if lit by footlights
    glow = Image.new('L', (CW, CH), 0)
    ImageDraw.Draw(glow).ellipse((ax0 - 60, ay1 - 260, ax1 + 60, ay1 + 200), fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    ground = Image.composite(Image.new('RGBA', (CW, CH), (255, 150, 70, 255)), ground, glow.point(lambda v: v // 3))
    # the print sinks a little into the pile at its edges
    soft = mask.filter(ImageFilter.GaussianBlur(6))
    img.paste(ground.convert('RGB'), (0, 0), soft)
    # the gold border: a thick rope and a fine inner line
    d = ImageDraw.Draw(img)
    r = (ax1 - ax0) / 2
    for w, col, off in ((16, GOLD_D, 0), (10, GOLD, 0), (3, GOLD, 22)):
        x0, y0, x1, y1 = ax0 - off * -1, ay0 + off, ax1 - off, ay1 - off
        x0 = ax0 + off
        rr = (x1 - x0) / 2
        d.arc((x0, y0, x1, y0 + 2 * rr), 180, 360, fill=col, width=w)
        d.line((x0, y0 + rr, x0, y1), fill=col, width=w)
        d.line((x1, y0 + rr, x1, y1), fill=col, width=w)
        d.line((x0, y1, x1, y1), fill=col, width=w)
    # a twist pattern along the rope
    for i in range(0, 360, 9):
        a = math.radians(180 + i / 2)
        cx, cy = (ax0 + ax1) / 2 + math.cos(a) * r, ay0 + r + math.sin(a) * r
        d.ellipse((cx - 3, cy - 3, cx + 3, cy + 3), fill=(240, 200, 120))
    # the valance: a band of darker velvet with scallops and a gold edge
    d.rectangle((0, 0, CW, 120), fill=(40, 5, 11))
    for i in range(9):
        cx = (i + 0.5) * CW / 9
        d.ellipse((cx - CW / 18, 60, cx + CW / 18, 160), fill=(40, 5, 11))
        d.arc((cx - CW / 18, 60, cx + CW / 18, 160), 0, 180, fill=GOLD, width=5)
        d.ellipse((cx - 9, 150, cx + 9, 168), fill=GOLD)
    d.line((0, 18, CW, 18), fill=GOLD, width=6)
    # the fringe: a gold braid and tassels
    fy = CH - 150
    d.rectangle((0, fy, CW, fy + 26), fill=GOLD_D)
    d.line((0, fy + 6, CW, fy + 6), fill=GOLD, width=4)
    d.line((0, fy + 20, CW, fy + 20), fill=GOLD, width=4)
    for i in range(int(CW / 9)):
        x = i * 9 + 4
        ln = 70 + (14 if i % 6 == 0 else 0) + random.randint(-6, 6)
        d.line((x, fy + 26, x + random.randint(-2, 2), fy + 26 + ln), fill=GOLD if i % 2 else (160, 116, 50), width=4)
    # tassel heads every few
    for i in range(0, CW, 96):
        d.ellipse((i + 34, fy + 20, i + 62, fy + 52), fill=GOLD)
    return img


cols, rows = 3, 2
atlas = Image.new('RGB', (CW * cols, CH * rows))
for n, (_, box) in enumerate(PANELS):
    atlas.paste(panel(box), ((n % cols) * CW, (n // cols) * CH))
atlas.save(OUT, 'WEBP', quality=88, method=6)
print(OUT, atlas.size)
