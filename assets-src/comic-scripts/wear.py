"""Worn-paper overlays for the comic pages: wrinkles, creases, age, scuffs, tears, tape, dog-ears.
python3 wear.py OUT_DIR   -> wear-cover/game/leaf/phone/right/call/map/focus/ask/seesby/fleet.webp
Each is a transparent 1200x1500 image laid over one 800x1000 page."""
import sys, os
import numpy as np, cv2
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
W, H = 1200, 1500
S = W / 800                     # page px -> texture px
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
STAGE = np.array([27, 26, 23], np.float32) / 255
LIGHT = np.array([255, 252, 236], np.float32) / 255
DARK = np.array([70, 52, 26], np.float32) / 255
AGE = np.array([160, 118, 52], np.float32) / 255

def noise(scale, seed):
    r = np.random.default_rng(seed)
    small = r.random((int(H / scale) + 3, int(W / scale) + 3)).astype(np.float32)
    big = cv2.resize(small, (int(small.shape[1] * scale), int(small.shape[0] * scale)), interpolation=cv2.INTER_CUBIC)
    return big[:H, :W]

def blob(cx, cy, rx, ry):
    return np.exp(-(((xx - cx * S) / (rx * S)) ** 2 + ((yy - cy * S) / (ry * S)) ** 2))

class Layer:
    """premultiplied RGBA accumulator, painted back to front"""
    def __init__(s): s.rgb = np.zeros((H, W, 3), np.float32); s.a = np.zeros((H, W), np.float32)
    def paint(s, col, a):
        a = np.clip(a, 0, 1)
        s.rgb = s.rgb * (1 - a[..., None]) + np.asarray(col, np.float32) * a[..., None] if np.ndim(col) == 1 else s.rgb * (1 - a[..., None]) + col * a[..., None]
        s.a = s.a * (1 - a) + a
    def save(s, name):
        rgb = np.where(s.a[..., None] > 1e-4, s.rgb / np.maximum(s.a[..., None], 1e-4), 0)
        im = np.dstack([np.clip(rgb, 0, 1) * 255, np.clip(s.a, 0, 1) * 255]).astype(np.uint8)
        Image.fromarray(im, 'RGBA').save(os.path.join(OUT, name), quality=82, alpha_quality=90, method=6)

def crease_height(pts, width, amp, seed):
    """a sharp fold along a wobbly polyline (page px), as a height field"""
    m = np.zeros((H, W), np.uint8)
    r = np.random.default_rng(seed)
    P = []
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        for t in np.linspace(0, 1, 24, endpoint=False):
            P.append(((x0 + (x1 - x0) * t) * S, (y0 + (y1 - y0) * t) * S))
    P.append((pts[-1][0] * S, pts[-1][1] * S))
    cv2.polylines(m, [np.int32(P)], False, 255, 2, cv2.LINE_AA)
    d = cv2.distanceTransform(255 - m, cv2.DIST_L2, 5)
    return amp * np.clip(1 - d / (width * S), 0, 1) ** 1.6

def shade(h, light=(-0.6, -0.8)):
    gy, gx = np.gradient(h)
    return gx * light[0] + gy * light[1]

def wrinkles(L, h, k_dark=1.0, k_light=0.8, tone=None):
    sd = shade(h)
    if tone is not None:
        L.paint(DARK, np.clip(-tone, 0, 1) * 0.13 * k_dark)
        L.paint(LIGHT, np.clip(tone, 0, 1) * 0.22 * k_light)
    L.paint(DARK, np.clip(-sd * 9, 0, 0.42) * k_dark)
    L.paint(LIGHT, np.clip(sd * 9, 0, 0.55) * k_light)

def segment_height(a, b, w, amp, taper=True):
    """one short fold between a and b (page px), tapered at both ends"""
    ax, ay, bx, by = a[0] * S, a[1] * S, b[0] * S, b[1] * S
    pad = w * S * 2
    if np.hypot(b[0] - a[0], b[1] - a[1]) < 1: return np.zeros((H, W), np.float32)
    x0, x1 = int(max(0, min(ax, bx) - pad)), int(min(W, max(ax, bx) + pad))
    y0, y1 = int(max(0, min(ay, by) - pad)), int(min(H, max(ay, by) + pad))
    h = np.zeros((H, W), np.float32)
    if x1 <= x0 or y1 <= y0: return h
    X, Y = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
    dx, dy = bx - ax, by - ay
    t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy + 1e-6), 0, 1)
    d = np.hypot(X - (ax + t * dx), Y - (ay + t * dy))
    sn = np.clip(np.sin(np.pi * t), 0, 1)
    env = sn ** 0.6 if taper else 0.6 + 0.4 * sn
    h[y0:y1, x0:x1] = amp * env * np.clip(1 - d / (w * S), 0, 1) ** 1.4
    return h

def crumple(spots, seed):
    """crumpled patches: flat facets tilted at random (Voronoi cells) with sharp folds between them,
    fading out from each spot. spots = [(cx, cy, radius, cells)] in page px.
    Returns (height for the folds, facet tone -1..1)."""
    r = np.random.default_rng(seed)
    h = np.zeros((H, W), np.float32)
    tone = np.zeros((H, W), np.float32)
    for (cx, cy, rad, n) in spots:
        sub = cv2.Subdiv2D((-400, -400, 1600, 1800))
        for _ in range(n):
            ang, dist = r.uniform(0, 2 * np.pi), rad * np.sqrt(r.uniform(0, 1.4))
            sub.insert((float(cx + np.cos(ang) * dist), float(cy + np.sin(ang) * dist)))
        facets, centres = sub.getVoronoiFacetList([])
        fade_map = np.exp(-(((xx / S - cx) ** 2 + (yy / S - cy) ** 2) / (rad * rad)) * 1.6)
        for f in facets:
            m = np.zeros((H, W), np.uint8)
            cv2.fillPoly(m, [np.int32(f * S)], 255, cv2.LINE_AA)
            tone += m.astype(np.float32) / 255 * r.uniform(-1, 1) * fade_map
        seen = set()
        for f in facets:
            for p, q in zip(f, np.roll(f, -1, axis=0)):
                key = (round(p[0] + q[0]), round(p[1] + q[1]))
                if key in seen: continue
                seen.add(key)
                mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
                fade = np.exp(-(((mx - cx) ** 2 + (my - cy) ** 2) / (rad * rad)) * 1.6)
                if fade < 0.1: continue
                h += segment_height(tuple(p), tuple(q), 2.2 + 1.6 * r.uniform(), r.choice([-1, 1]) * fade * (0.25 + 0.3 * r.uniform()), taper=False)
    h += cv2.GaussianBlur(noise(120, seed + 7), (0, 0), 20) * 0.9
    return h, cv2.GaussianBlur(tone, (0, 0), 0.8)

def age(L, seed, edge=0.16, spots=()):
    d = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy]) / S
    n = noise(30, seed)
    L.paint(AGE, np.clip(1 - d / (34 + 30 * n), 0, 1) ** 1.5 * edge)
    for (cx, cy, r, a) in spots:
        nn = noise(6, seed + int(cx))
        L.paint(AGE, np.clip(blob(cx, cy, r, r * 0.8) * 1.6 - 0.35 - nn * 0.5, 0, 1) * a)

def scuffs(L, seed, sides, depth=14, amount=0.5):
    r = np.random.default_rng(seed)
    d = {'l': xx / S, 'r': (W - 1 - xx) / S, 't': yy / S, 'b': (H - 1 - yy) / S}
    near = np.zeros((H, W), np.float32)
    for sd in sides: near = np.maximum(near, np.clip(1 - d[sd] / depth, 0, 1))
    speck = (noise(1.6, seed) > 0.72).astype(np.float32) * (noise(18, seed + 1) > 0.42)
    L.paint(LIGHT, cv2.GaussianBlur(speck * near, (0, 0), 0.6) * amount)

def rough_poly(pts, seed, jag=2.2, step=5):
    r = np.random.default_rng(seed)
    out = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
        n = max(2, int(np.hypot(x1 - x0, y1 - y0) / step))
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(((x0 + (x1 - x0) * t) * S + r.normal(0, jag * S), (y0 + (y1 - y0) * t) * S + r.normal(0, jag * S)))
    return np.int32(out)

def poly_mask(P, blur=0.7):
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [P], 255, cv2.LINE_AA)
    return cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), blur)

def tear(L, pts, seed, reveal=STAGE):
    """paper missing inside pts (page px); a white fibrous rim where it tore"""
    hole = poly_mask(rough_poly(pts, seed))
    ring = np.clip(cv2.dilate(hole, np.ones((7, 7), np.uint8)) - hole, 0, 1)
    fib = (noise(1.4, seed + 3) > 0.35).astype(np.float32)
    L.paint(DARK, cv2.GaussianBlur(np.clip(cv2.dilate(hole, np.ones((15, 15), np.uint8)) - hole, 0, 1), (0, 0), 4) * 0.35)
    L.paint(LIGHT, ring * (0.55 + 0.45 * fib))
    L.paint(reveal, hole)

def rip(L, pts, seed, gap=2.2):
    """a split running in from the edge"""
    r = np.random.default_rng(seed)
    P = []
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        for t in np.linspace(0, 1, 10, endpoint=False):
            P.append(((x0 + (x1 - x0) * t) * S + r.normal(0, 2.2), (y0 + (y1 - y0) * t) * S + r.normal(0, 2.2)))
    P.append((pts[-1][0] * S, pts[-1][1] * S))
    m = np.zeros((H, W), np.uint8)
    for i in range(len(P) - 1):
        w = max(1, int(gap * S * (1 - i / len(P)) + 1))
        cv2.line(m, np.int32(P[i]), np.int32(P[i + 1]), 255, w, cv2.LINE_AA)
    m = m.astype(np.float32) / 255
    rim = np.clip(cv2.dilate(m, np.ones((7, 7), np.uint8)) - m, 0, 1) * (noise(1.4, seed) > 0.3)
    L.paint(DARK, cv2.GaussianBlur(cv2.dilate(m, np.ones((9, 9), np.uint8)), (0, 0), 3) * 0.3)
    L.paint(LIGHT, rim * 0.9)
    L.paint(STAGE, m)

def tape(L, cx, cy, w, h, ang, seed):
    """a strip of old yellowed tape (page px)"""
    r = np.random.default_rng(seed)
    a = np.deg2rad(ang); ca, sa = np.cos(a), np.sin(a)
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    pts = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in corners]
    # jagged cut ends: rough only the short sides
    P = []
    for i, ((x0, y0), (x1, y1)) in enumerate(zip(pts, pts[1:] + pts[:1])):
        n = 14
        for t in np.linspace(0, 1, n, endpoint=False):
            j = 1.6 if i % 2 == 1 else 0.25
            P.append(((x0 + (x1 - x0) * t) * S + r.normal(0, j * S), (y0 + (y1 - y0) * t) * S + r.normal(0, j * S)))
    m = poly_mask(np.int32(P), 0.6)
    edge = np.clip(m - cv2.erode(m, np.ones((5, 5), np.uint8)), 0, 1)
    L.paint(np.array([236, 214, 150], np.float32) / 255, m * (0.42 + 0.08 * noise(8, seed)))
    L.paint(np.array([200, 168, 96], np.float32) / 255, edge * 0.35)
    L.paint(LIGHT, m * np.clip(noise(40, seed + 2) - 0.55, 0, 1) * 0.6)   # glossy streak

def dog_ear(L, corner, size, seed):
    """fold one page corner over (page px)"""
    s = size
    cx, cy = {'tr': (800, 0), 'tl': (0, 0), 'br': (800, 1000), 'bl': (0, 1000)}[corner]
    sx = -1 if cx == 800 else 1; sy = -1 if cy == 1000 else 1
    a, b, c = (cx, cy), (cx + sx * s, cy), (cx, cy + sy * s)
    gone = poly_mask(rough_poly([a, b, c], seed, 0.4, 8), 0.6)
    flap_pts = [(cx + sx * s, cy), (cx + sx * s * 0.98, cy + sy * s * 0.98), (cx, cy + sy * s)]
    flap = poly_mask(rough_poly(flap_pts, seed + 1, 0.4, 8), 0.6)
    sh = cv2.GaussianBlur(np.roll(np.roll(flap, int(5 * S * sx), 1), int(6 * S * sy), 0), (0, 0), 6)
    L.paint(STAGE, gone)
    L.paint(DARK, np.clip(sh - flap, 0, 1) * 0.5)
    t = np.clip(((xx / S - cx) * sx + (yy / S - cy) * sy) / s, 0, 1.2)
    L.paint(np.array([232, 226, 190], np.float32) / 255, flap)
    L.paint(DARK, flap * (0.05 + 0.12 * (1.2 - t)))
    fold = np.clip(1 - np.abs(((xx / S - cx) * sx + (yy / S - cy) * sy) - s) / 2.0, 0, 1) * (flap + gone > 0.01)
    L.paint(LIGHT, fold * 0.8)

# ------------------------------------------------------------------ cover (spine on the left)
L = Layer()
h, tn = crumple([(640, 860, 190, 26), (110, 110, 120, 12)], 11)
h += crease_height([(800, 140), (560, 420), (300, 760), (150, 1000)], 14, 1.33, 12)
wrinkles(L, h, tone=tn)
age(L, 13, 0.2, spots=[(700, 520, 22, 0.12), (110, 880, 30, 0.1)])
scuffs(L, 14, 'ltb', 16, 0.75)
scuffs(L, 15, 'r', 8, 0.45)
rip(L, [(800, 610), (770, 618), (742, 640)], 16)
tape(L, 768, 626, 86, 30, -28, 17)
dog_ear(L, 'tr', 46, 18)
L.save('wear-cover.webp')

# ------------------------------------------------------------------ game page (left page: spine on the right)
L = Layer()
h, tn = crumple([(150, 860, 200, 26), (700, 110, 110, 10)], 21)
h += crease_height([(0, 420), (300, 470), (800, 520)], 14, 1.04, 22)
wrinkles(L, h, 0.9, 0.75, tone=tn)
age(L, 23, 0.18, spots=[(90, 150, 26, 0.1), (520, 930, 18, 0.1)])
scuffs(L, 24, 'ltb', 10, 0.4)
tear(L, [(0, 700), (26, 712), (34, 742), (18, 770), (0, 778)], 25)
tape(L, 40, 120, 110, 32, -40, 26)
L.save('wear-game.webp')

# ------------------------------------------------------------------ research + build page (right page)
L = Layer()
h, tn = crumple([(660, 150, 160, 20), (280, 910, 180, 20)], 31)
h += crease_height([(0, 470), (420, 440), (800, 455)], 14, 1.24, 32)
wrinkles(L, h, tone=tn)
age(L, 33, 0.16, spots=[(740, 330, 20, 0.1), (60, 980, 26, 0.1)])
scuffs(L, 34, 'rtb', 10, 0.4)
tear(L, [(610, 0), (640, 24), (676, 20), (700, 0)], 35)
rip(L, [(800, 880), (776, 872), (752, 880), (728, 874)], 36, 1.8)
L.save('wear-leaf.webp')

# ------------------------------------------------------------------ phone page (left page)
L = Layer()
h, tn = crumple([(230, 150, 190, 24), (630, 900, 120, 12)], 41)
h += crease_height([(0, 250), (380, 330), (800, 300)], 14, 0.95, 42)
wrinkles(L, h, 0.9, 0.75, tone=tn)
age(L, 43, 0.18, spots=[(420, 960, 24, 0.1)])
scuffs(L, 44, 'ltb', 10, 0.4)
dog_ear(L, 'bl', 58, 45)
L.save('wear-phone.webp')

# ------------------------------------------------------------------ map + close-up page (right page)
L = Layer()
h, tn = crumple([(560, 830, 200, 26), (130, 110, 110, 10)], 51)
h += crease_height([(380, 0), (420, 380), (470, 1000)], 14, 1.04, 52)
wrinkles(L, h, tone=tn)
age(L, 53, 0.2, spots=[(90, 520, 24, 0.12), (700, 960, 20, 0.1)])
scuffs(L, 54, 'rtb', 12, 0.45)
tear(L, [(728, 0), (744, 30), (772, 40), (788, 72), (800, 80), (800, 0)], 55)
tape(L, 742, 60, 100, 30, 38, 56)
L.save('wear-right.webp')


# ------------------------------------------------------------------ 2:47 phone page (right page)
L = Layer()
h, tn = crumple([(620, 180, 170, 18), (200, 880, 190, 22)], 61)
h += crease_height([(560, 0), (520, 500), (590, 1000)], 14, 1.1, 62)
wrinkles(L, h, tone=tn)
age(L, 63, 0.18, spots=[(80, 420, 22, 0.1), (720, 760, 26, 0.1)])
scuffs(L, 64, 'rtb', 11, 0.42)
rip(L, [(800, 300), (772, 306), (748, 322)], 65)
tape(L, 770, 312, 90, 30, -24, 66)
dog_ear(L, 'br', 52, 67)
L.save('wear-call.webp')

# ------------------------------------------------------------------ map + close-up page (left page)
L = Layer()
h, tn = crumple([(220, 820, 200, 24), (660, 120, 120, 10)], 71)
h += crease_height([(0, 600), (400, 560), (800, 610)], 14, 1.0, 72)
wrinkles(L, h, 0.9, 0.75, tone=tn)
age(L, 73, 0.2, spots=[(110, 300, 24, 0.12), (600, 950, 20, 0.1)])
scuffs(L, 74, 'ltb', 12, 0.45)
tear(L, [(0, 0), (64, 0), (50, 22), (30, 30), (14, 58), (0, 66)], 75)
tape(L, 52, 50, 96, 30, -40, 76)
L.save('wear-map.webp')
print('ok')

# ------------------------------------------------------------------ close-up page (right page)
L = Layer()
h, tn = crumple([(640, 820, 180, 22), (140, 140, 110, 10)], 81)
h += crease_height([(0, 640), (420, 600), (800, 650)], 14, 1.05, 82)
wrinkles(L, h, tone=tn)
age(L, 83, 0.18, spots=[(700, 420, 22, 0.1), (90, 900, 26, 0.1)])
scuffs(L, 84, 'rtb', 11, 0.42)
rip(L, [(800, 520), (774, 528), (750, 546)], 85)
dog_ear(L, 'tr', 44, 86)
L.save('wear-focus.webp')

# ------------------------------------------------------------------ AI question page (left page)
L = Layer()
h, tn = crumple([(180, 500, 180, 20), (680, 930, 120, 12)], 91)
h += crease_height([(300, 0), (260, 480), (320, 1000)], 14, 0.95, 92)
wrinkles(L, h, 0.9, 0.75, tone=tn)
age(L, 93, 0.18, spots=[(60, 760, 24, 0.12)])
scuffs(L, 94, 'ltb', 11, 0.42)
rip(L, [(0, 300), (26, 306), (50, 322)], 95)
tape(L, 30, 312, 90, 30, 26, 96)
L.save('wear-ask.webp')

# ------------------------------------------------------------------ Seesby page (right page)
L = Layer()
h, tn = crumple([(620, 620, 180, 18), (120, 930, 120, 12)], 101)
h += crease_height([(500, 0), (540, 480), (480, 1000)], 14, 0.95, 102)
wrinkles(L, h, 0.9, 0.75, tone=tn)
age(L, 103, 0.18, spots=[(740, 240, 24, 0.12)])
scuffs(L, 104, 'rtb', 11, 0.42)
dog_ear(L, 'br', 48, 105)
L.save('wear-seesby.webp')

# ------------------------------------------------------------------ Seesby scan page (left page)
L = Layer()
h, tn = crumple([(200, 180, 170, 18), (660, 860, 130, 12)], 111)
h += crease_height([(0, 540), (400, 580), (800, 530)], 14, 0.95, 112)
wrinkles(L, h, 0.9, 0.75, tone=tn)
age(L, 113, 0.18, spots=[(70, 880, 24, 0.12)])
scuffs(L, 114, 'ltb', 11, 0.42)
rip(L, [(0, 660), (28, 652), (54, 664)], 115)
tape(L, 34, 656, 90, 30, -22, 116)
L.save('wear-fleet.webp')
