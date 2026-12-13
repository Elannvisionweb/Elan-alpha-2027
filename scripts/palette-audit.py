import sys, glob, numpy as np
from PIL import Image
def audit(path, nav_px=64):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)/255
    im = im[nav_px:]  # drop the HTML nav bar
    hsv = np.asarray(Image.fromarray((im*255).astype(np.uint8)).convert('HSV')).astype(np.float32)
    h = hsv[...,0]*360/255; s = hsv[...,1]/255; v = hsv[...,2]/255
    lum = 0.2126*im[...,0]+0.7152*im[...,1]+0.0722*im[...,2]
    lit = v > 0.2
    gold = (h>=20)&(h<=55)&(s>=0.35)&lit
    warm = ((h<=60)|(h>=330))&(s>=0.25)&lit
    cool = (h>=150)&(h<=300)&(s>=0.2)&lit
    pct=np.percentile(lum,[5,50,99.5])
    return dict(p5=pct[0], p50=pct[1], p995=pct[2], dark=(lum<0.06).mean()*100, gold=gold.mean()*100, gold_of_lit=gold.sum()/max(lit.sum(),1)*100, warm_of_lit=warm.sum()/max(lit.sum(),1)*100, cool_of_lit=cool.sum()/max(lit.sum(),1)*100, mean_lum=lum.mean())
for f in sys.argv[1:]:
    r = audit(f)
    print(f"{f.split('/')[-1]:>14}  dark<6%:{r['dark']:5.1f}%  gold:{r['gold']:5.1f}%  gold/lit:{r['gold_of_lit']:5.1f}%  warm/lit:{r['warm_of_lit']:5.1f}%  cool/lit:{r['cool_of_lit']:5.1f}%  meanL:{r['mean_lum']:.3f}  black(p5):{r['p5']:.3f}  mid(p50):{r['p50']:.3f}  peak(p99.5):{r['p995']:.3f}")
