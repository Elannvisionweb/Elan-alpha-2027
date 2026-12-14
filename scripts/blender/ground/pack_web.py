"""Ground maps for the site: per set an albedo, a normal and an ORM (R ao, G roughness, B metallic), WebP.
    python scripts/blender/ground/pack_web.py asset-src/ground-plaza/textures public/assets/ground"""
import sys, os
import numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
SETS = {'plaza': 2048, 'path': 2048, 'medallion': 2048, 'brass': 512}
for name, size in SETS.items():
    rs = lambda im: im if im.size[0] == size else im.resize((size, size), Image.LANCZOS)
    a = rs(Image.open(f'{src}/{name}_basecolor.png').convert('RGB'))
    a.save(f'{dst}/{name}_albedo.webp', quality=86, method=6)
    n = rs(Image.open(f'{src}/{name}_normal.png').convert('RGB'))
    n.save(f'{dst}/{name}_normal.webp', quality=92, method=6)
    ao = np.asarray(rs(Image.open(f'{src}/{name}_ao.png').convert('L')))
    ro = np.asarray(rs(Image.open(f'{src}/{name}_roughness.png').convert('L')))
    mp = f'{src}/{name}_metallic.png'
    me = np.asarray(rs(Image.open(mp).convert('L'))) if os.path.exists(mp) else np.zeros_like(ao)
    Image.fromarray(np.stack([ao, ro, me], -1)).save(f'{dst}/{name}_orm.webp', quality=90, method=6)
    print(name, 'done')
