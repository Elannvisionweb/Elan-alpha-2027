"""
Edge-padded copies of each performer's art, for the solid 3D bodies (scripts/blender/cast3d.py).

The flat figures cut their outline out of the art's alpha. A real 3D body is a little bigger than the
drawing from some angles and its sides project onto the outline's edge, so the colour has to carry on
past the alpha instead of stopping at it. This bleeds every map outwards (push-pull fill) and drops the
alpha.
  python scripts/blender/pad-cast-art.py        (needs numpy, opencv-python-headless, pillow)
Writes public/assets/cast/<id>-{color,back}-solid.webp.
"""
import os

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CAST = os.path.join(ROOT, 'public', 'assets', 'cast')


def push_pull(rgb, w):
    """Fills where w == 0 with a smooth extension of the colours where w > 0."""
    levels = []
    c = rgb * w[..., None]
    while min(c.shape[:2]) > 8:
        levels.append((c, w))
        c = cv2.pyrDown(c)
        w = cv2.pyrDown(w)
    col = c / np.maximum(w, 1e-6)[..., None]
    for c, w in reversed(levels):
        up = cv2.resize(col, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR)
        cur = c / np.maximum(w, 1e-6)[..., None]
        a = np.clip(w * 4, 0, 1)[..., None]
        col = cur * a + up * (1 - a)
    return col


for id in ['ringmaster', 'clown', 'jester', 'magician']:
    color = np.asarray(Image.open(os.path.join(CAST, f'{id}-color.webp')).convert('RGBA')).astype(np.float32) / 255
    alpha = color[..., 3]
    # trust only the solid interior: the antialiased rim carries background colour
    core = cv2.erode((alpha > 0.5).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
    for kind in ['color', 'back']:  # solid bodies shade from their real geometry: no normal map
        src = np.asarray(Image.open(os.path.join(CAST, f'{id}-{kind}.webp')).convert('RGB')).astype(np.float32) / 255
        if src.shape[:2] != core.shape:
            src = cv2.resize(src, (core.shape[1], core.shape[0]), interpolation=cv2.INTER_AREA)
        filled = push_pull(src, core.copy())
        out = src * core[..., None] + filled * (1 - core[..., None])
        img = Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8), 'RGB')
        path = os.path.join(CAST, f'{id}-{kind}-solid.webp')
        img.save(path, 'WEBP', quality=88, method=6)
        print(path, os.path.getsize(path))
