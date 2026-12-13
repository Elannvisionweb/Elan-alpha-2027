"""Builds the two painted scenery flats inside the big top from the user's reference painting.

  python scripts/inside-flats.py            (reads design-refs/inside-ref.webp, writes public/assets/inside/)

Left flat: sky, juggling pins, aerialists, umbrella dancer, clowns on springs, elephant, sax monkey.
Right flat: bear on the wire, knife wheel, cage, the fire-eating jester, the second sax monkey. The painted
flame is inpainted away; the page draws a live one (src/three/inside/FireBreath). The bottoms fade where the
painting's own crowd begins: the 3D house stands in front instead.
"""
import cv2, numpy as np
from PIL import Image

im = cv2.imread('design-refs/inside-ref.webp')


def sm(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, x0, y0, x1, y1, alpha_fn, inpaint=None):
    c = im[y0:y1, x0:x1].copy()
    if inpaint is not None:
        c = cv2.inpaint(c, inpaint(c, x0, y0), 18, cv2.INPAINT_TELEA)
    h, w = c.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    a = alpha_fn(xs + x0, ys + y0).clip(0, 1)
    rgba = np.dstack([cv2.cvtColor(c, cv2.COLOR_BGR2RGB), (a * 255).astype(np.uint8)])
    img = Image.fromarray(rgba).resize((int(w * 1.5), int(h * 1.5)), Image.LANCZOS)
    img.save(f'public/assets/inside/{name}.webp', quality=88, method=6)
    print(name, img.size)


def aL(X, Y):
    bottom = 1 - sm(520, 640, Y)
    monkey = (1 - sm(220, 300, X)) * (1 - sm(780, 860, Y))
    return np.maximum(bottom, monkey) * (1 - sm(560, 655, X)) * sm(0, 30, Y) * sm(0, 24, X)


def aR(X, Y):
    bottom = 1 - sm(560, 660, Y)
    monkey = sm(1610, 1690, X) * (1 - sm(820, 878, Y))
    return np.maximum(bottom, monkey) * sm(1300, 1400, X) * sm(0, 30, Y) * (1 - sm(1975, 2000, X))


def fire_mask(c, x0, y0):
    hsv = cv2.cvtColor(c, cv2.COLOR_BGR2HSV)
    h, w = c.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    X, Y = xs + x0, ys + y0
    hot = (hsv[..., 2] > 170) & (hsv[..., 1] > 40) & (((hsv[..., 0] < 35) | (hsv[..., 0] > 165)) | (hsv[..., 1] < 90))
    zone = (X < 1470) & (Y < 330) & ~((X > 1420) & (Y > 270))
    return cv2.dilate((hot & zone).astype(np.uint8) * 255, np.ones((9, 9), np.uint8))


save('flat-left', 0, 0, 660, 860, aL)
save('flat-right', 1300, 0, 2000, 880, aR, fire_mask)
