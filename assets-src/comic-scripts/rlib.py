"""Panel art for the 3D comic prototype, same riso print look as riso.py.

python3 panels.py OUT_DIR   (needs OUT_DIR/figure.png from riso.py)
"""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

INTER = '/usr/share/fonts/opentype/inter/Inter-Black.otf'

def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
PAPER, LIME, GREEN = hexc('#efeec2'), hexc('#9bd655'), hexc('#2f9a48')
ORANGE, PEACH, PINK, BLACK = hexc('#ec5b2c'), hexc('#f3ad95'), hexc('#ea7f86'), hexc('#1d1a1a')

class Sheet:
    def __init__(s, w, h):
        s.W, s.H = w, h
        s.yy, s.xx = np.mgrid[0:h, 0:w].astype(np.float32)

    def noise(s, scale, seed):
        r = np.random.default_rng(seed)
        small = r.random((s.H // scale + 2, s.W // scale + 2)).astype(np.float32)
        return cv2.resize(small, (s.W + 2 * scale, s.H + 2 * scale), interpolation=cv2.INTER_CUBIC)[:s.H, :s.W]

    def halftone(s, tone, cell=11, angle=15, soft=1.0):
        a = np.deg2rad(angle)
        u = (s.xx * np.cos(a) + s.yy * np.sin(a)) / cell
        v = (-s.xx * np.sin(a) + s.yy * np.cos(a)) / cell
        du, dv = u - np.floor(u) - 0.5, v - np.floor(v) - 0.5
        d = np.sqrt(du * du + dv * dv) * cell
        r = np.sqrt(np.clip(tone, 0, 1)) * cell * 0.62
        return np.clip((r - d) / soft + 0.5, 0, 1) * (tone > 0.02)

    def shift(s, a, dx, dy):
        return cv2.warpAffine(a, np.float32([[1, 0, dx], [0, 1, dy]]), (s.W, s.H), borderValue=0)

    def rough(s, cov, seed, var=0.18, dropp=0.035):
        dens = 1 - var + var * np.clip(s.noise(40, seed), 0, 1)
        drop = (np.random.default_rng(seed + 9).random((s.H, s.W)) > dropp).astype(np.float32)
        drop = cv2.GaussianBlur(drop, (3, 3), 0)
        return np.clip(cov, 0, 1) * dens * (0.55 + 0.45 * drop)

    def composite(s, plates, base=None):
        out = np.ones((s.H, s.W, 3), np.float32) * PAPER if base is None else base.copy()
        for cov, col in plates:
            a = cov[..., None]
            out = out * (1 - a * (1 - col))
        return out

    def paper(s, img, seed=1):
        n1 = (np.random.default_rng(seed).random((s.H, s.W)) - 0.5) * 0.06
        n2 = (s.noise(3, seed + 1) - 0.5) * 0.04
        return np.clip(img + (n1 + n2)[..., None], 0, 1)

    def mask(s, draw_fn):
        im = Image.new('L', (s.W, s.H), 0)
        draw_fn(ImageDraw.Draw(im))
        return np.asarray(im).astype(np.float32) / 255

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
def save(arr, name, alpha=None):
    a = (np.clip(arr, 0, 1) * 255).astype(np.uint8)
    if alpha is not None:
        a = np.dstack([a, (np.clip(alpha, 0, 1) * 255).astype(np.uint8)])
    Image.fromarray(a).save(os.path.join(OUT, name), quality=88, method=6) if name.endswith('.webp') else Image.fromarray(a).save(os.path.join(OUT, name))

def F(sz): return ImageFont.truetype(INTER, sz)

