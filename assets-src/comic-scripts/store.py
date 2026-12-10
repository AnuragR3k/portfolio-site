"""Comic store backdrop behind the 3D comic, in the same riso print look.

python3 store.py OUT_DIR BANGERS_FONT
  -> store-wall.webp  (2400x1200: ceiling, sign, lamps, wall racks of made-up covers)
  -> store-front.webp (2400x360, transparent: counter with long boxes)
Every cover title and the store name are invented. The scene is printed on paper,
then lit by the lamps and sunk into the dark, so the comic stays the brightest thing."""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
FONT = sys.argv[2] if len(sys.argv) > 2 else 'bangers.woff2'

def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
COL = {'peach': hexc('#f3ad95'), 'lime': hexc('#9bd655'), 'orange': hexc('#ec5b2c'),
       'green': hexc('#2f9a48'), 'ink': hexc('#1d1a1a')}
PAPER, INK = hexc('#efeec2'), hexc('#1d1a1a')
ORDER = ['peach', 'lime', 'orange', 'green', 'ink']           # print order, ink last
ANG = {'peach': 0, 'lime': 15, 'orange': 75, 'green': 30, 'ink': 45}
MIS = {'peach': (2, -1), 'lime': (-2, -1), 'orange': (2, 2), 'green': (-1, 2), 'ink': (0, 0)}
def bangers(sz): return ImageFont.truetype(FONT, sz)


class Print:
    """five ink plates, each with a solid layer and a tone layer (halftoned at the end)"""
    def __init__(s, w, h):
        s.W, s.H = w, h
        s.im = {(p, k): Image.new('L', (w, h), 0) for p in ORDER for k in 'st'}
        s.d = {key: ImageDraw.Draw(im) for key, im in s.im.items()}
        s.alpha = Image.new('L', (w, h), 0)
        s.da = ImageDraw.Draw(s.alpha)

    def clear(s, fn):                      # knock a shape out of every plate (occlusion)
        for key in s.d: fn(s.d[key], 0)
        fn(s.da, 255)

    def solid(s, p, fn): fn(s.d[(p, 's')], 255); fn(s.da, 255)
    def tone(s, p, t, fn): fn(s.d[(p, 't')], int(255 * t)); fn(s.da, 255)
    def erase(s, p, fn): fn(s.d[(p, 's')], 0); fn(s.d[(p, 't')], 0)

    def render(s, seed, light):
        yy, xx = np.mgrid[0:s.H, 0:s.W].astype(np.float32)
        rng = np.random.default_rng(seed)
        out = np.ones((s.H, s.W, 3), np.float32) * PAPER
        for p in ORDER:
            sol = np.asarray(s.im[(p, 's')]).astype(np.float32) / 255
            ton = np.asarray(s.im[(p, 't')]).astype(np.float32) / 255
            a = np.deg2rad(ANG[p]); cell = 7.0
            u = (xx * np.cos(a) + yy * np.sin(a)) / cell
            v = (-xx * np.sin(a) + yy * np.cos(a)) / cell
            du, dv = u - np.floor(u) - 0.5, v - np.floor(v) - 0.5
            dist = np.sqrt(du * du + dv * dv) * cell
            r = np.sqrt(np.clip(ton, 0, 1)) * cell * 0.62
            ht = np.clip(r - dist + 0.5, 0, 1) * (ton > 0.02)
            cov = np.maximum(sol, ht)
            dx, dy = MIS[p]
            cov = cv2.warpAffine(cov, np.float32([[1, 0, dx], [0, 1, dy]]), (s.W, s.H), borderValue=0)
            small = rng.random((s.H // 40 + 2, s.W // 40 + 2)).astype(np.float32)
            dens = 0.84 + 0.16 * cv2.resize(small, (s.W + 80, s.H + 80), interpolation=cv2.INTER_CUBIC)[:s.H, :s.W]
            cov = np.clip(cov, 0, 1) * np.clip(dens, 0, 1)
            out = out * (1 - cov[..., None] * (1 - COL[p]))
        grain = (rng.random((s.H, s.W)).astype(np.float32) - 0.5) * 0.05
        out = np.clip(out + grain[..., None], 0, 1)
        L = light[..., None]
        return np.clip(INK * (1 - L) + out * L, 0, 1)


def poly(pts): return lambda d, f: d.polygon([tuple(map(float, q)) for q in pts], fill=f)
def rect(x0, y0, x1, y1): return lambda d, f: d.rectangle([x0, y0, x1, y1], fill=f)
def ell(x0, y0, x1, y1): return lambda d, f: d.ellipse([x0, y0, x1, y1], fill=f)
def line(pts, w): return lambda d, f: d.line([tuple(map(float, q)) for q in pts], fill=f, width=w, joint='curve')
def text(x, y, t, sz, anchor='la'): return lambda d, f: d.text((x, y), t, font=bangers(sz), fill=f, anchor=anchor)
def outline(P, x0, y0, x1, y1, w=3):
    for r in (rect(x0, y0, x1, y0 + w), rect(x0, y1 - w, x1, y1), rect(x0, y0, x0 + w, y1), rect(x1 - w, y0, x1, y1)):
        P.solid('ink', r)

def star(cx, cy, r0, r1, n, rot=0.0):
    a = np.linspace(0, 2 * np.pi, 2 * n, endpoint=False) + rot
    rr = np.where(np.arange(2 * n) % 2 == 0, r1, r0)
    return list(zip(cx + rr * np.cos(a), cy + rr * np.sin(a)))


# ------------------------------------------------------------------ made-up covers
TITLES = ['LAG', 'PING', 'BYTE', 'NULL', 'AFK', '404', 'LOOT', 'ROOT', 'HEX', 'BOSS', 'COMBO', 'PIXEL',
          'GLITCH', 'DEBUG', 'CRIT', 'NOOB', 'PATCH', 'SPAWN', 'QUEST', 'TURBO', 'SHELL', 'STACK', 'CACHE',
          'NEON', 'GHOST', 'ORBIT', 'KAIJU', 'VOLT', 'HACK', 'FPS', 'GG', 'MOD', 'RNG', 'NERF', 'BUFF', 'ULT']
ARTS = ['hero', 'burst', 'bolt', 'city', 'robot', 'pad', 'num', 'speed', 'cat', 'eye']
BGS = [('orange', .55), ('lime', 1.0), ('peach', .7), ('green', .45), ('paper', 0), ('ink', 1.0), ('lime', .5), ('orange', 1.0)]

def cover(P, x0, y0, w, h, rng, title):
    x1, y1 = x0 + w, y0 + h
    P.clear(rect(x0, y0, x1, y1))
    bgp, bgt = BGS[rng.integers(len(BGS))]
    dark = bgp == 'ink'
    if bgp != 'paper':
        (P.solid if bgt >= 1 else (lambda p, fn: P.tone(p, bgt, fn)))(bgp, rect(x0, y0, x1, y1))
    cx, cy = x0 + w / 2, y0 + h * 0.6
    fg = 'paper' if dark else 'ink'
    def fill(fn, p=None):
        p = p or fg
        if p == 'paper':
            for q in ORDER: P.erase(q, fn)
        else: P.solid(p, fn)
    acc = [c for c in ('orange', 'lime', 'peach', 'green') if c != bgp][rng.integers(3)]
    art = ARTS[rng.integers(len(ARTS))]
    if art == 'hero':
        fill(ell(cx - w * .36, cy - w * .4, cx + w * .36, cy + w * .32), acc)
        fill(ell(cx - 13, cy - 38, cx + 13, cy - 10))
        fill(poly([(cx - 34, y1), (cx - 22, cy - 6), (cx + 22, cy - 6), (cx + 34, y1)]))
    elif art == 'burst':
        fill(poly(star(cx, cy, w * .22, w * .44, 11, rng.random())), acc)
        fill(text(cx, cy + 2, ['ZAP', 'BAM', 'KRAK', 'WOW'][rng.integers(4)], 30, 'mm'))
    elif art == 'bolt':
        fill(ell(cx - w * .38, cy - w * .38, cx + w * .38, cy + w * .38), acc)
        fill(poly([(cx + 6, cy - 46), (cx - 22, cy + 6), (cx - 2, cy + 6), (cx - 10, cy + 46), (cx + 22, cy - 8), (cx + 2, cy - 8)]))
    elif art == 'city':
        fill(ell(cx + 4, cy - 52, cx + 40, cy - 16), acc)
        xs = x0 + 4
        while xs < x1 - 4:
            bw = rng.integers(12, 24); bh = rng.integers(26, 70)
            fill(rect(xs, y1 - bh, min(xs + bw, x1 - 4), y1)); xs += bw + 2
    elif art == 'robot':
        fill(rect(cx - 30, cy - 30, cx + 30, cy + 22)); fill(line([(cx, cy - 30), (cx, cy - 46)], 4))
        fill(ell(cx - 6, cy - 52, cx + 6, cy - 40), acc)
        fill(ell(cx - 20, cy - 16, cx - 4, cy), acc); fill(ell(cx + 4, cy - 16, cx + 20, cy), acc)
        fill(rect(cx - 40, cy + 30, cx + 40, y1))
    elif art == 'pad':
        fill(ell(cx - 46, cy - 22, cx - 6, cy + 30)); fill(ell(cx + 6, cy - 22, cx + 46, cy + 30))
        fill(rect(cx - 26, cy - 22, cx + 26, cy + 14))
        fill(rect(cx - 33, cy - 3, cx - 15, cy + 3), acc); fill(rect(cx - 27, cy - 9, cx - 21, cy + 9), acc)
        fill(ell(cx + 16, cy - 8, cx + 26, cy + 2), acc); fill(ell(cx + 26, cy + 2, cx + 36, cy + 12), acc)
    elif art == 'num':
        fill(text(cx + 3, cy + 3, str(rng.integers(1, 10)), 120, 'mm'), acc)
        fill(text(cx - 2, cy - 2, str(rng.integers(1, 10)), 120, 'mm'))
    elif art == 'speed':
        for k in range(18):
            a = k / 18 * 2 * np.pi + rng.random() * .1
            fill(line([(cx + 26 * np.cos(a), cy + 26 * np.sin(a)), (cx + 120 * np.cos(a), cy + 120 * np.sin(a))], 3), acc)
        fill(ell(cx - 11, cy - 30, cx + 11, cy - 8)); fill(poly([(cx - 22, cy + 40), (cx - 14, cy - 6), (cx + 14, cy - 6), (cx + 22, cy + 40)]))
    elif art == 'cat':
        fill(ell(cx - 32, cy - 26, cx + 32, cy + 30))
        fill(poly([(cx - 30, cy - 8), (cx - 26, cy - 44), (cx - 6, cy - 24)])); fill(poly([(cx + 30, cy - 8), (cx + 26, cy - 44), (cx + 6, cy - 24)]))
        fill(ell(cx - 18, cy - 6, cx - 6, cy + 6), acc); fill(ell(cx + 6, cy - 6, cx + 18, cy + 6), acc)
    else:  # eye
        fill(ell(cx - 46, cy - 24, cx + 46, cy + 24))
        fill(ell(cx - 20, cy - 20, cx + 20, cy + 20), acc)
        fill(ell(cx - 8, cy - 8, cx + 8, cy + 8))
    # title band
    band = [c for c in ('lime', 'orange', 'peach', 'ink', 'paper') if c != bgp][rng.integers(4)]
    bh = int(h * 0.24)
    P.clear(rect(x0, y0, x1, y0 + bh))
    if band != 'paper': P.solid(band, rect(x0, y0, x1, y0 + bh))
    tcol = 'paper' if band in ('ink', 'orange') else 'ink'
    sz = 36 if len(title) <= 4 else (30 if len(title) <= 5 else 24)
    if tcol == 'paper':
        for q in ORDER: P.erase(q, text(x0 + 8, y0 + bh / 2 + 2, title, sz, 'lm'))
    else:
        P.solid('ink', text(x0 + 8, y0 + bh / 2 + 2, title, sz, 'lm'))
    # issue box + barcode
    P.clear(rect(x1 - 26, y0 + bh - 2, x1 - 4, y0 + bh + 20))
    P.solid('ink', text(x1 - 15, y0 + bh + 9, str(rng.integers(1, 99)), 16, 'mm'))
    outline(P, x1 - 26, y0 + bh - 2, x1 - 4, y0 + bh + 20, 2)
    P.clear(rect(x0 + 6, y1 - 22, x0 + 34, y1 - 6))
    bx = x0 + 8
    while bx < x0 + 32:
        bw = rng.integers(1, 3); P.solid('ink', rect(bx, y1 - 20, bx + bw - 1, y1 - 8)); bx += bw + rng.integers(1, 3)
    outline(P, x0, y0, x1, y1, 3)


# ------------------------------------------------------------------ the wall
W, H = 2400, 1200
P = Print(W, H)
rng = np.random.default_rng(7)

P.tone('green', 0.62, rect(0, 0, W, H))                    # painted wall
P.solid('ink', rect(0, 0, W, 34))                          # ceiling edge
for x in range(0, W, 46):                                  # vertical wall boards
    P.solid('ink', rect(x, 34, x + 2, H))

ROWS = [410, 620, 830, 1040]                               # ledge tops
CW, CH = 126, 190
for ri, yb in enumerate(ROWS):
    x = 14 + rng.integers(0, 40)
    while x < W - CW:
        if rng.random() < 0.05:                            # a gap where someone took one
            x += CW + 12; continue
        tilt = rng.integers(-3, 4)
        cover(P, x, yb - CH + 6 + tilt, CW, CH, rng, TITLES[rng.integers(len(TITLES))])
        x += CW + rng.integers(8, 18)
    # ledge: wood strip with an ink lip
    P.clear(rect(0, yb, W, yb + 22))
    P.tone('orange', 0.6, rect(0, yb, W, yb + 22))
    P.solid('ink', rect(0, yb, W, yb + 3)); P.solid('ink', rect(0, yb + 19, W, yb + 25))
    for gx in range(0, W, 90):
        P.solid('ink', rect(gx + rng.integers(0, 40), yb + 9, gx + 30 + rng.integers(0, 50), yb + 10))
# uprights
for ux in (0, 600, 1196, 1796, 2384):
    P.clear(rect(ux, 200, ux + 16, H))
    P.solid('ink', rect(ux, 200, ux + 16, H)); P.tone('lime', 0.35, rect(ux + 4, 200, ux + 7, H))

# header strip with bunting, above the racks
P.clear(rect(0, 34, W, 214))
P.tone('green', 0.62, rect(0, 34, W, 214))
for x in range(0, W, 46): P.solid('ink', rect(x, 34, x + 2, 214))
for side in ((20, 860), (1540, 2380)):
    xs = np.linspace(side[0], side[1], 15)
    ys = 182 + 22 * np.sin(np.linspace(0, np.pi, 15))
    P.solid('ink', line(list(zip(xs, ys)), 3))
    for i in range(14):
        mx, my = (xs[i] + xs[i + 1]) / 2, (ys[i] + ys[i + 1]) / 2
        c = ['lime', 'orange', 'peach'][i % 3]
        tri = [(xs[i] + 6, ys[i] + 1), (xs[i + 1] - 6, ys[i + 1] + 1), (mx, my + 42)]
        P.clear(poly(tri)); P.solid(c, poly(tri))
        P.solid('ink', line(tri + [tri[0]], 3))

# store sign, hanging from two chains
sx0, sx1, sy0, sy1 = 880, 1520, 64, 176
for cxn in (sx0 + 60, sx1 - 60): P.solid('ink', line([(cxn, 34), (cxn, sy0)], 4))
P.clear(rect(sx0, sy0, sx1, sy1)); P.solid('ink', rect(sx0, sy0, sx1, sy1))
P.erase('ink', rect(sx0 + 10, sy0 + 10, sx1 - 10, sy0 + 13)); P.erase('ink', rect(sx0 + 10, sy1 - 13, sx1 - 10, sy1 - 10))
P.solid('orange', text((sx0 + sx1) / 2 + 5, (sy0 + sy1) / 2 + 5, 'SAVE POINT COMICS', 74, 'mm'))
P.solid('lime', text((sx0 + sx1) / 2, (sy0 + sy1) / 2, 'SAVE POINT COMICS', 74, 'mm'))
P.erase('ink', text((sx0 + sx1) / 2, (sy0 + sy1) / 2, 'SAVE POINT COMICS', 74, 'mm'))

# pendant lamps
LAMPS = [(430, 118), (1970, 118)]
for lx, ly in LAMPS:
    P.solid('ink', line([(lx, 34), (lx, ly - 30)], 4))
    shade = [(lx - 26, ly - 32), (lx + 26, ly - 32), (lx + 70, ly + 14), (lx - 70, ly + 14)]
    P.clear(poly(shade)); P.solid('orange', poly(shade)); P.solid('ink', line(shade + [shade[0]], 4))
    P.clear(ell(lx - 20, ly + 4, lx + 20, ly + 30)); P.solid('ink', line([(lx - 20, ly + 17), (lx + 20, ly + 17)], 1))

# light: two lamp pools, a softer glow behind the book, dark corners
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def cone(lx, ly, spread=0.62, reach=1350):
    d = np.clip(yy - ly, 0, None)
    half = 70 + d * spread
    k = np.clip(1 - np.abs(xx - lx) / half, 0, 1) ** 1.4
    return k * np.clip(1 - d / reach, 0, 1) * (yy > ly - 10)
light = 0.16 + 0.62 * (cone(*LAMPS[0]) + cone(*LAMPS[1]))
light += 0.30 * np.exp(-(((xx - W / 2) / 620) ** 2 + ((yy - H * 0.5) / 420) ** 2))
light += 0.42 * np.exp(-(((xx - W / 2) / 420) ** 2 + ((yy - 120) / 90) ** 2))     # sign spotlight
for lx, ly in LAMPS: light += 0.6 * np.exp(-(((xx - lx) / 40) ** 2 + ((yy - ly - 18) / 20) ** 2))
vig = 1 - 0.55 * (((xx - W / 2) / (W / 2)) ** 2 * 0.7 + ((yy - H / 2) / (H / 2)) ** 2 * 0.5)
light = np.clip(light * vig, 0, 0.8)
light = cv2.GaussianBlur(light, (0, 0), 6)
wall = P.render(3, light)
Image.fromarray((wall * 255).astype(np.uint8)).save(os.path.join(OUT, 'store-wall.webp'), quality=78, method=6)

# ------------------------------------------------------------------ the counter (front layer)
FW, FH = 2400, 360
Q = Print(FW, FH)
TOP = 210
Q.tone('green', 0.5, rect(0, TOP + 26, FW, FH))                   # counter front
for x in range(0, FW, 240): Q.solid('ink', rect(x, TOP + 26, x + 5, FH))
Q.solid('ink', rect(0, TOP + 26, FW, TOP + 32))
Q.tone('orange', 0.7, rect(0, TOP, FW, TOP + 26)); Q.solid('ink', rect(0, TOP, FW, TOP + 4))   # wood top
for gx in range(0, FW, 70): Q.solid('ink', rect(gx + rng.integers(0, 30), TOP + 12, gx + 26 + rng.integers(0, 40), TOP + 13))

def longbox(x0, x1, y0, labels):
    y1 = TOP
    # comic tops peeking out of the box
    x = x0 + 12
    while x < x1 - 14:
        h = rng.integers(16, 30); c = ['lime', 'orange', 'peach', 'paper', 'ink', 'green'][rng.integers(6)]
        Q.clear(rect(x, y0 - h, x + 9, y0 + 4))
        if c != 'paper': Q.solid(c, rect(x, y0 - h, x + 9, y0 + 4))
        Q.solid('ink', rect(x, y0 - h, x + 1, y0 + 4)); x += rng.integers(6, 11)
    # divider tabs
    for i, lab in enumerate(labels):
        tx = x0 + 40 + i * (x1 - x0 - 120) / max(1, len(labels) - 1)
        tab = rect(tx, y0 - 62, tx + 74, y0 + 4)
        Q.clear(tab); Q.solid('ink', text(tx + 37, y0 - 40, lab, 26, 'mm')); outline(Q, tx, y0 - 62, tx + 74, y0 + 4, 3)
    # box front
    Q.clear(rect(x0, y0, x1, y1)); Q.tone('peach', 0.55, rect(x0, y0, x1, y1)); outline(Q, x0, y0, x1, y1, 4)
    Q.solid('ink', rect(x0, y0 + 16, x1, y0 + 19))
    lx = (x0 + x1) / 2
    Q.clear(rect(lx - 90, y0 + 42, lx + 90, y0 + 92)); outline(Q, lx - 90, y0 + 42, lx + 90, y0 + 92, 3)
    Q.solid('orange', text(lx, y0 + 68, 'BACK ISSUES', 32, 'mm'))

longbox(60, 640, 92, ['NEW', 'A-M', 'N-Z'])
longbox(1760, 2340, 92, ['$1', 'RARE', 'MISC'])
# a short stack of comics by the left box
for i, (h, c) in enumerate([(10, 'orange'), (10, 'lime'), (10, 'peach'), (10, 'ink'), (10, 'lime')]):
    y = TOP - (i + 1) * 11; x = 680 + rng.integers(-8, 9)
    Q.clear(rect(x, y, x + 180, y + h)); Q.solid(c, rect(x, y, x + 180, y + h)); outline(Q, x, y, x + 180, y + h, 2)
# a "sale" starburst card on a stick by the right box
Q.solid('ink', line([(1690, TOP), (1690, 120)], 5))
sb = star(1690, 92, 40, 64, 12)
Q.clear(poly(sb)); Q.solid('lime', poly(sb)); Q.solid('ink', line(sb + [sb[0]], 4))
Q.solid('ink', text(1690, 94, 'SALE', 30, 'mm'))

fyy, fxx = np.mgrid[0:FH, 0:FW].astype(np.float32)
fl = 0.30 + 0.45 * np.exp(-(((fxx - W / 2) / 900) ** 2)) + 0.35 * sum(np.clip(1 - np.abs(fxx - lx) / 560, 0, 1) for lx, _ in LAMPS)
fl = np.clip(fl * (1 - 0.35 * (fyy / FH) ** 2), 0, 0.82)
front = Q.render(5, fl)
alpha = cv2.GaussianBlur(np.asarray(Q.alpha).astype(np.float32) / 255, (3, 3), 0)
rgba = np.dstack([(front * 255).astype(np.uint8), (alpha * 255).astype(np.uint8)])
Image.fromarray(rgba, 'RGBA').save(os.path.join(OUT, 'store-front.webp'), quality=80, alpha_quality=90, method=6)
print('ok', os.path.getsize(os.path.join(OUT, 'store-wall.webp')), os.path.getsize(os.path.join(OUT, 'store-front.webp')))
