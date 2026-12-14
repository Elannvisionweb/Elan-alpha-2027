"""Inside the big top: cut the user's layered key art into the textures InsideShow.tsx and PaintedHouse.tsx use.

  python scripts/inside-layers.py

Sources (4096 x 2304, transparent PNGs taken out of the Figma SVG exports in Downloads):
  design-refs/inside-layers/side.png    the performers either side of the stage, the jester's painted fire
  design-refs/inside-layers/crowd.png   the standing crowd, seen from behind
  design-refs/inside-layers/circus.png  the whole composition (reference only)

Writes public/assets/inside/:
  flame.webp                        the jester's fire on its own, animated by the breath in InsideShow
  crowd-front.webp                  the crowd, for the foreground layer
  crowd-band.webp                   a band of heads and shoulders, wrapped round the tiers
The side performers themselves are 3D models: scripts/inside-models.py, then scripts/blender/inside_performers.py.
The fire crop here must match FLAME in src/three/inside/Performers.tsx.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design-refs' / 'inside-layers'
OUT = ROOT / 'public' / 'assets' / 'inside'

RIGHT = ((2150, 0, 4096, 1950), 0.62)
# the fire, in the right flat's crop (pixels of the crop, before scaling)
FLAME = (0, 0, 900, 700)


def save(im: Image.Image, name: str, q=88):
    im.save(OUT / name, 'WEBP', quality=q, method=6)
    print(name, im.size, round((OUT / name).stat().st_size / 1024), 'KB')


def fire_mask(rgba: np.ndarray) -> np.ndarray:
    """Hot paint: bright, warm and nearly opaque. The red haze behind it is darker and thinner, so it stays."""
    rgb = rgba[..., :3] / 255.0
    a = rgba[..., 3] / 255.0
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    warm = (r >= g) & (g >= b * 0.8)
    hot = (mx > 0.62) & warm & ((sat > 0.3) | (mx > 0.88))
    # the dark red strokes inside the flame belong to it too: grow the mask a little and keep warm reds there
    m = Image.fromarray((hot & (a > 0.5)).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))
    grown = np.array(m) / 255.0
    reds = warm & (r > 0.35) & (a > 0.5)
    return np.clip(np.maximum(hot * 1.0, grown * reds), 0, 1) * a


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    side = Image.open(SRC / 'side.png').convert('RGBA')

    (box, s) = RIGHT
    right = side.crop(box)
    arr = np.array(right).astype(np.float32)
    x0, y0, x1, y1 = FLAME
    zone = arr[y0:y1, x0:x1]
    m = fire_mask(zone)
    # feather the zone's own edges so nothing is cut square
    yy, xx = np.mgrid[0:y1 - y0, 0:x1 - x0]
    edge = np.clip(np.minimum((x1 - x0 - 1 - xx) / 40.0, (y1 - y0 - 1 - yy) / 40.0), 0, 1)
    m *= edge
    flame = zone.copy()
    flame[..., 3] = m * 255
    fl = Image.fromarray(flame.clip(0, 255).astype(np.uint8), 'RGBA')
    save(fl.resize((round(fl.width * s), round(fl.height * s)), Image.LANCZOS), 'flame.webp', q=90)

    crowd = Image.open(SRC / 'crowd.png').convert('RGBA')
    front = crowd.crop((0, 1050, 4096, 2304))
    save(front.resize((2048, round(front.height * 2048 / 4096)), Image.LANCZOS), 'crowd-front.webp', q=86)
    band = crowd.crop((800, 1180, 3300, 1800))
    save(band.resize((2048, round(band.height * 2048 / band.width)), Image.LANCZOS), 'crowd-band.webp', q=84)


if __name__ == '__main__':
    main()
