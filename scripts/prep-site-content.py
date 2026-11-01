"""
Copies this year's zonal artwork and workshop posters out of the fest's current site
folder, resized and converted to WebP, into public/assets/site/. Photos from past
editions are deliberately left out.

  python scripts/prep-site-content.py "C:/path/to/Elan_Beta_Hosted-main/Frontend/src/assets"

Only needed again if those images change.
"""
import sys
from pathlib import Path

from PIL import Image, ImageOps

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'public' / 'assets' / 'site'
OUT.mkdir(parents=True, exist_ok=True)


def save(rel, name, max_side, quality=80):
    im = ImageOps.exif_transpose(Image.open(SRC / rel)).convert('RGB')
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    dest = OUT / f'{name}.webp'
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, quality=quality, method=6)


for z in ['breakfree', 'vivid_motion', 'syncd_souls', 'glitz_and_glamour', 'campus_idol']:
    slug = z.replace('_', '-')
    save(f'zonals/{z}_photo.jpg', f'zonals/{slug}', 660, 82)
    save(f'zonals/{z}_qr.jpg', f'zonals/{slug}-qr', 305, 88)

save('workshops_posters/workshop.png', 'workshops/ml-foundations', 1000, 82)
save('workshops_posters/fighter_aircraft_workshop.png', 'workshops/fighter-aircraft', 1000, 82)

total = sum(p.stat().st_size for p in OUT.rglob('*.webp'))
print(len(list(OUT.rglob('*.webp'))), 'images,', total // 1024, 'KB')
