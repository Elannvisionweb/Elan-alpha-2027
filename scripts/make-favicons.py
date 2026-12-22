"""Render the tab and home-screen icons from public/favicon.svg (the Elan sunburst on its dark tile).

The SVG is the one source: a rounded-rect tile plus two paths of straight-edged polygons (M x y x y ... Z),
traced from the sunburst in public/assets/design/logo.webp. The second path (class "fine": the short inner rays
and the "!" dot) is under a pixel wide at 16 px and only blurs the burst into a disc, so the SVG hides it below
24 px and the 16 px icon here leaves it out too.
Run from the repo root:  python scripts/make-favicons.py
Writes public/favicon.ico (16 + 32 + 48), favicon-32.png, favicon-48.png (Google Search asks for multiples of
48 px), favicon-192.png, favicon-512.png (web app manifest) and apple-touch-icon.png.
"""
import re
from PIL import Image, ImageDraw, ImageFilter

SVG = open('public/favicon.svg', encoding='utf-8').read()
TILE = re.search(r'<rect[^>]*rx="([\d.]+)"[^>]*fill="(#[0-9a-f]{6})"', SVG)
RX, TILE_FILL = float(TILE.group(1)), TILE.group(2)
PATHS = re.findall(r'<path( class="fine")? fill="(#[0-9a-f]{6})" d="([^"]+)"', SVG)
GLYPH_FILL = PATHS[0][1]


def polys(d):
    nums = [[float(n) for n in re.findall(r'-?[\d.]+', p)] for p in d.split('Z') if p.strip()]
    return [list(zip(p[0::2], p[1::2])) for p in nums]


BOLD = [p for fine, _, d in PATHS if not fine for p in polys(d)]
POLYS = [p for _, _, d in PATHS for p in polys(d)]


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def render(size, glyph_scale=1.0, rx=RX, ss=16, polys=POLYS):
    """Tile + glyph at `size` px, drawn ss times larger and box-filtered down (no ringing)."""
    big = size * ss
    k = big / 64
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, big - 1, big - 1), radius=rx * k, fill=rgb(TILE_FILL) + (255,))
    for poly in polys:
        d.polygon([((x - 32) * glyph_scale * k + big / 2, (y - 32) * glyph_scale * k + big / 2) for x, y in poly],
                  fill=rgb(GLYPH_FILL) + (255,))
    return img.resize((size, size), Image.BOX)


def crisp(img, amount):
    """Unsharp the glyph edges so the rays stay apart at tab size (alpha keeps the tile's soft corners)."""
    r, g, b, a = img.split()
    sharp = Image.merge('RGB', (r, g, b)).filter(ImageFilter.UnsharpMask(radius=0.6, percent=amount, threshold=0))
    return Image.merge('RGBA', (*sharp.split(), a))


# tab sizes: glyph a touch larger (less dead tile) and sharpened
ico16 = crisp(render(16, glyph_scale=1.16, polys=BOLD), 60)
ico32 = crisp(render(32, glyph_scale=1.06), 70)
ico48 = crisp(render(48, glyph_scale=1.03), 40)
ico32.save('public/favicon-32.png', optimize=True)
ico48.save('public/favicon-48.png', optimize=True)
ico48.save('public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)], append_images=[ico16, ico32])
render(192).save('public/favicon-192.png', optimize=True)
render(512, ss=8).save('public/favicon-512.png', optimize=True)
# iOS masks its own rounded corners and shows transparency as black: full-bleed square tile
render(180, rx=0).convert('RGB').save('public/apple-touch-icon.png', optimize=True)
print('wrote favicon.ico, favicon-32/48/192/512.png, apple-touch-icon.png')
