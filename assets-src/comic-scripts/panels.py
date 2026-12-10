"""Panel art for the 3D comic prototype, same riso print look as riso.py.

python3 panels.py OUT_DIR   (needs OUT_DIR/figure.png from riso.py)
"""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]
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

def save(arr, name, alpha=None):
    a = (np.clip(arr, 0, 1) * 255).astype(np.uint8)
    if alpha is not None:
        a = np.dstack([a, (np.clip(alpha, 0, 1) * 255).astype(np.uint8)])
    Image.fromarray(a).save(os.path.join(OUT, name), quality=88, method=6) if name.endswith('.webp') else Image.fromarray(a).save(os.path.join(OUT, name))

def F(sz): return ImageFont.truetype(INTER, sz)

# ================================================================ phone panel (left page)
# panel 728x928 css px, drawn at 2x
P = Sheet(1456, 1856)
cx, cy = 728, 900
glow = np.exp(-(((P.xx - cx) / 560) ** 2 + ((P.yy - cy) / 640) ** 2) * 1.6)
desk_line = P.mask(lambda d: [d.line([(0, 1500 + i * 3), (1456, 1180 + i * 3)], fill=255, width=6) for i in range(1)])
grain = P.mask(lambda d: [d.line([(0, 1560 + k * 70), (1456, 1240 + k * 70)], fill=255, width=2) for k in range(6)])
plates = [
    (P.rough(P.halftone(glow * 0.95, 14, 75), 3), ORANGE),
    (P.rough(P.halftone(np.clip((P.yy - 1250) / 900, 0, 1) * 0.5, 10, 15) * (P.yy > P.xx * -0.22 + 1500), 4), LIME),
    (P.rough(desk_line + grain * 0.8, 5, 0.07, 0.01), BLACK),
]
bg = P.paper(P.composite(plates))
# moon window, top left
moon = P.mask(lambda d: (d.rectangle([90, 90, 520, 560], outline=255, width=8), d.line([(305, 90), (305, 560)], fill=255, width=6), d.line([(90, 325), (520, 325)], fill=255, width=6)))
crescent = P.mask(lambda d: d.ellipse([360, 140, 470, 250], fill=255)) * (1 - P.mask(lambda d: d.ellipse([385, 125, 495, 235], fill=255)))
bg = P.paper(P.composite([(P.rough(P.halftone(P.mask(lambda d: d.rectangle([98, 98, 512, 552], fill=255)) * 0.35, 9, 45), 7), BLACK),
                          (P.rough(moon, 8, 0.05, 0.01), BLACK), (P.shift(crescent, 6, 5), LIME)], bg), 2)
save(bg, 'p-phone-bg.webp')

# phone cut-out (separate layer so it can lift off the page)
Q = Sheet(760, 1240)
body = Q.mask(lambda d: d.rounded_rectangle([40, 40, 720, 1200], radius=90, fill=255))
screen = Q.mask(lambda d: d.rounded_rectangle([80, 110, 680, 1130], radius=50, fill=255))
outline = np.clip(body - Q.mask(lambda d: d.rounded_rectangle([54, 54, 706, 1186], radius=78, fill=255)), 0, 1)
card = Q.mask(lambda d: d.rounded_rectangle([120, 640, 640, 900], radius=34, fill=255))
txt = Image.new('L', (Q.W, Q.H), 0); td = ImageDraw.Draw(txt)
td.text((380, 330), '2:47', font=F(200), fill=255, anchor='mm')
td.text((380, 470), 'THURSDAY', font=F(44), fill=255, anchor='mm')
td.text((150, 672), 'ALERT', font=F(54), fill=255)
td.text((150, 748), '500 errors x37', font=F(36), fill=255)
td.text((150, 806), 'checkout-api  ·  now', font=F(30), fill=255)
txt = np.asarray(txt).astype(np.float32) / 255
cardtxt = txt * card
scr_txt = txt * (1 - card)
bezel = (body - screen).clip(0, 1)
plates = [
    (Q.rough(Q.shift(screen * (1 - card), -7, 5), 11), LIME),
    (Q.rough(Q.halftone(screen * 0.25 * (Q.yy / 1240), 7, 45), 12), GREEN),
    (Q.rough(Q.shift(card * (1 - cardtxt), 6, -5), 13), ORANGE),
    (Q.rough(np.clip(bezel + outline + scr_txt, 0, 1), 14, 0.06, 0.01), BLACK),
]
ph = Q.paper(Q.composite(plates), 3)
alpha = cv2.GaussianBlur(np.clip(cv2.dilate(body, np.ones((15, 15), np.uint8)), 0, 1), (0, 0), 1)
save(ph, 'p-phone.webp', alpha)

# ================================================================ speed-lines close-up (right page, bottom)
R = Sheet(1456, 1008)
cx, cy = 1050, 470
ang = np.arctan2(R.yy - cy, R.xx - cx)
rad = np.hypot(R.xx - cx, R.yy - cy)
r = np.random.default_rng(5)
n = 90
k = (ang + np.pi) / (2 * np.pi) * n
idx = np.floor(k).astype(int) % n
frac = k - np.floor(k)
width = r.uniform(0.08, 0.42, n)[idx]
start = r.uniform(260, 520, n)[idx]
lines = ((np.abs(frac - 0.5) < width / 2) & (rad > start)).astype(np.float32)
lines = cv2.GaussianBlur(lines, (3, 3), 0)
burst = np.exp(-((rad / 520) ** 2))
plates = [
    (R.rough(np.ones((R.H, R.W), np.float32) * 0.92, 21), LIME),
    (R.rough(R.halftone(burst * 0.8, 12, 75), 22), ORANGE),
    (R.rough(lines * 0.95, 23, 0.06, 0.01), BLACK),
]
save(R.paper(R.composite(plates), 4), 'p-close-bg.webp')

# head-and-shoulders crop of the print-style figure
fig = Image.open(os.path.join(OUT, 'figure.png'))
fw, fh = fig.size
head = fig.crop((0, 0, fw, int(fh * 0.40)))
head.save(os.path.join(OUT, 'p-close-fig.webp'), quality=88, method=6)

# figure for the cover layer
fig.save(os.path.join(OUT, 'figure.webp'), quality=88, method=6)
Image.open(os.path.join(OUT, 'cover_bg.png')).convert('RGB').save(os.path.join(OUT, 'cover-bg.webp'), quality=86, method=6)

# ================================================================ inside paper (page texture)
T = Sheet(800, 1000)
save(T.paper(T.composite([(T.rough(T.halftone(np.ones((T.H, T.W), np.float32) * 0.05, 10, 15), 31), LIME)]), 9), 'page.webp')
print('ok', head.size)
