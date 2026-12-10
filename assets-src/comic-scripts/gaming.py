"""Page 1 art: twelve hours of gaming. python3 gaming.py OUT_DIR (needs OUT_DIR/p-close-fig.webp)"""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rlib import Sheet, save, PAPER, LIME, GREEN, ORANGE, PEACH, PINK, BLACK
from lobby import lobby_screen

OUT = sys.argv[1]

# ---------------------------------------------------------------- background 1456x1856 (2x of 728x928)
P = Sheet(1456, 1856)
TL, TR, BR, BL = (150, 150), (1320, 110), (1310, 830), (160, 860)   # monitor outer quad
def quad(d, pts, **kw): d.polygon([tuple(p) for p in pts], **kw)
def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
def inset(q, k):
    cx = sum(p[0] for p in q) / 4; cy = sum(p[1] for p in q) / 4
    return [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in q]
outer = [TL, TR, BR, BL]
inner = inset(outer, 0.94)
mon = P.mask(lambda d: quad(d, outer, fill=255))
scr = P.mask(lambda d: quad(d, inner, fill=255))
bezel = np.clip(mon - scr, 0, 1)
stand = P.mask(lambda d: quad(d, [(650, 840), (820, 836), (880, 1060), (590, 1064)], fill=255))
stand_in = P.mask(lambda d: quad(d, [(664, 850), (806, 846), (862, 1050), (608, 1054)], fill=255))

# the screen shows the Valorant lobby, redrawn as print plates (see lobby.py)
LOBBY = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'valorant-lobby.png')
lobby_in, lobby_plates = lobby_screen(P, inner, LOBBY)

# desk, keyboard, mouse, cans
desk = P.mask(lambda d: (d.line([(0, 1080), (1456, 1060)], fill=255, width=7), d.line([(0, 1600), (1456, 1580)], fill=255, width=5)))
kb_q = [(420, 1170), (1150, 1160), (1210, 1330), (360, 1342)]
kb = P.mask(lambda d: quad(d, kb_q, fill=255))
def keys(d):
    for r in range(5):
        for c in range(14):
            u0, u1 = c / 14 + 0.006, (c + 1) / 14 - 0.006
            v0, v1 = r / 5 + 0.02, (r + 1) / 5 - 0.02
            top = lambda u: lerp(kb_q[0], kb_q[1], u)
            bot = lambda u: lerp(kb_q[3], kb_q[2], u)
            pts = [lerp(top(u0), bot(u0), v0), lerp(top(u1), bot(u1), v0), lerp(top(u1), bot(u1), v1), lerp(top(u0), bot(u0), v1)]
            d.polygon(pts, outline=255, width=3)
keyl = P.mask(keys)
kb_outline = P.mask(lambda d: d.polygon(kb_q, outline=255, width=7))
mouse = P.mask(lambda d: d.ellipse([1250, 1200, 1350, 1340], outline=255, width=7))
mouse_f = P.mask(lambda d: d.ellipse([1250, 1200, 1350, 1340], fill=255))
pad = P.mask(lambda d: quad(d, [(1200, 1170), (1420, 1166), (1440, 1380), (1196, 1384)], outline=255, width=4))
def cans(d, fill):
    for i, (x, y) in enumerate(((70, 860), (205, 900))):
        w, h = 120, 230
        if fill:
            d.rounded_rectangle([x, y, x + w, y + h], radius=18, fill=255)
        else:
            d.rounded_rectangle([x, y, x + w, y + h], radius=18, outline=255, width=7)
            d.ellipse([x, y - 16, x + w, y + 16], outline=255, width=6)
            d.polygon([(x + 70, y + 60), (x + 38, y + 125), (x + 62, y + 125), (x + 48, y + 180), (x + 88, y + 105), (x + 64, y + 105), (x + 82, y + 60)], outline=255, width=5)
can_f = P.mask(lambda d: cans(d, True))
can_l = P.mask(lambda d: cans(d, False))
label = P.mask(lambda d: [d.rectangle([x + 4, y + 40, x + 116, y + 200], fill=255) for (x, y) in ((70, 860), (205, 900))])

glow = np.exp(-(((P.xx - 740) / 900) ** 2 + ((P.yy - 480) / 700) ** 2) * 2.2) * (1 - mon)
plates = [
    (P.rough(P.halftone(glow * 0.9, 14, 75), 3), ORANGE),
    *lobby_plates,
    (P.rough(P.shift(label, 8, 6) * can_f, 7), ORANGE),
    (P.rough(P.halftone(kb * 0.5, 7, 15), 8), LIME),
    (P.rough(P.shift(mouse_f, 6, 5), 9), PEACH),
    (P.rough(P.halftone(np.clip((P.yy - 1080) / 700, 0, 1) * 0.35 * (P.yy > 1080), 10, 45), 10), BLACK),
    (P.rough(np.clip(bezel + stand - stand_in + desk + kb_outline + keyl * 0.9 + mouse + pad + can_l, 0, 1), 11, 0.06, 0.01), BLACK),
]
save(P.paper(P.composite(plates), 6), 'p-game-bg.webp')

# ---------------------------------------------------------------- him with a headset (from the close-up crop)
head = np.asarray(Image.open(os.path.join(OUT, 'p-close-fig.webp')).convert('RGBA')).astype(np.float32) / 255
Hh, Ww = head.shape[:2]
Q = Sheet(Ww, Hh)
band = Q.mask(lambda d: d.arc([46, 12, 424, 508], 192, 348, fill=255, width=34))
band_in = Q.mask(lambda d: d.arc([60, 26, 410, 494], 198, 342, fill=255, width=10))
cups = Q.mask(lambda d: (d.rounded_rectangle([22, 214, 112, 356], radius=34, fill=255), d.rounded_rectangle([350, 208, 440, 350], radius=34, fill=255)))
cups_in = Q.mask(lambda d: (d.rounded_rectangle([38, 230, 96, 340], radius=24, fill=255), d.rounded_rectangle([366, 224, 424, 334], radius=24, fill=255)))
def boom(d):
    pts = [(70 + 140 * t + 0 * t * t, 350 + 70 * t - 20 * t * (1 - t)) for t in np.linspace(0, 1, 20)]
    d.line(pts, fill=255, width=12, joint='curve')
    d.ellipse([196, 400, 232, 432], fill=255)
mic = Q.mask(boom)
gear = np.clip(band + cups + mic, 0, 1)
plates = [
    (Q.shift(band_in, -5, 4), LIME),
    (np.clip(band - band_in, 0, 1), BLACK),
    (np.clip(cups - cups_in, 0, 1) + mic, BLACK),
    (Q.shift(cups_in, 5, -4), ORANGE),
]
rgb = head[..., :3].copy()
a = head[..., 3:4]
base = rgb * a + PAPER * (1 - a)
over = Q.composite(plates, base)
alpha = np.maximum(head[..., 3], cv2.GaussianBlur(cv2.dilate(gear, np.ones((9, 9), np.uint8)), (0, 0), 1))
save(over, 'p-game-fig.webp', alpha)
print('ok')
