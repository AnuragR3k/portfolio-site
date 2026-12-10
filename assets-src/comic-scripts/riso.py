"""Restyle the character art as a misregistered riso / halftone print.

python3 riso.py OUT_DIR
Writes cover.png (4:5 comic cover) and figure.png (RGBA cut-out, same print look).
"""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
SRC = '/home/user/portfolio-site/assets-src/character-main.png'
FONT = '/tmp/riso/charles.ttf'
rng = np.random.default_rng(7)

# palette (sRGB 0..1)
def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
PAPER = hexc('#efeec2')
LIME = hexc('#9bd655')
GREEN = hexc('#2f9a48')
ORANGE = hexc('#ec5b2c')
PEACH = hexc('#f3ad95')
PINK = hexc('#ea7f86')
BLACK = hexc('#1d1a1a')

# ---------------------------------------------------------------- source prep
rgb = np.array(Image.open(SRC).convert('RGB'))
logo = np.zeros(rgb.shape[:2], np.uint8)
cv2.rectangle(logo, (945, 706), (1020, 812), 255, -1)       # crest
cv2.rectangle(logo, (820, 820), (1002, 934), 255, -1)       # sponsor
cv2.ellipse(logo, (1142, 832), (34, 54), 0, 0, 360, 255, -1)  # sleeve badge
cv2.ellipse(logo, (772, 848), (20, 38), 0, 0, 360, 255, -1)   # sleeve ball
nonwhite = (rgb.min(2) < 225).astype(np.uint8) * 255
m = cv2.dilate(cv2.bitwise_and(logo, nonwhite), np.ones((5, 5), np.uint8))
rgb = cv2.inpaint(rgb, m, 9, cv2.INPAINT_TELEA)

# silhouette: everything not connected to the white border
fg = (rgb.min(2) < 238).astype(np.uint8)
fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(fg, 8)
big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
fg = (lab == big).astype(np.uint8) * 255
fill = fg.copy(); mm = np.zeros((fg.shape[0] + 2, fg.shape[1] + 2), np.uint8)
cv2.floodFill(fill, mm, (0, 0), 128)
sil = (fill != 128).astype(np.float32)

gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.float32)
hue, sat = hsv[..., 0] * 2, hsv[..., 1] / 255

skin = ((hue >= 8) & (hue <= 45) & (sat > 0.16) & (gray > 0.33) & (gray < 0.93)).astype(np.float32) * sil
skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
navy = ((hue > 195) & (hue < 265) & (sat > 0.22) & (gray < 0.55)).astype(np.float32) * sil
line = np.clip((0.40 - gray) / 0.16, 0, 1) * sil * (1 - navy)
mid = np.clip((0.70 - gray) / 0.40, 0, 1) * sil * (1 - skin) * (1 - navy) * (gray > 0.30)
cloth = sil * (1 - skin) * (1 - navy) * (gray >= 0.40)
cloth_shade = np.clip((0.96 - gray) / 0.30, 0, 1) * cloth
skin_shade = np.clip((0.80 - gray) / 0.30, 0, 1) * skin
# hair = dark pixels in the top part of the figure
ys, xs = np.nonzero(sil)
y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
hairzone = np.zeros_like(sil); hairzone[:int(y0 + 0.17 * (y1 - y0))] = 1

# ---------------------------------------------------------------- placement
W, H = 1600, 2000
fh = 1760
s = fh / (y1 - y0)
tx = W * 0.53 - s * (x0 + x1) / 2
ty = H - 40 - s * y1
M = np.float32([[s, 0, tx], [0, s, ty]])

def place(a, interp=cv2.INTER_AREA):
    return cv2.warpAffine(a, M, (W, H), flags=interp, borderValue=0)

S = place(sil); LN = place(line); MID = place(mid); NV = place(navy)
SK = place(skin); SKS = place(skin_shade); CL = place(cloth); CLS = place(cloth_shade)
HZ = place(hairzone * (gray < 0.35) * sil)
G = place(gray)

# ---------------------------------------------------------------- helpers
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def halftone(tone, cell=11, angle=15, soft=1.0):
    a = np.deg2rad(angle)
    u = (xx * np.cos(a) + yy * np.sin(a)) / cell
    v = (-xx * np.sin(a) + yy * np.cos(a)) / cell
    du, dv = u - np.floor(u) - 0.5, v - np.floor(v) - 0.5
    d = np.sqrt(du * du + dv * dv) * cell
    r = np.sqrt(np.clip(tone, 0, 1)) * cell * 0.62
    return np.clip((r - d) / soft + 0.5, 0, 1) * (tone > 0.02)

def shift(a, dx, dy):
    return cv2.warpAffine(a, np.float32([[1, 0, dx], [0, 1, dy]]), (W, H), borderValue=0)

def noise(scale, seed):
    r = np.random.default_rng(seed)
    small = r.random((H // scale + 2, W // scale + 2)).astype(np.float32)
    return cv2.resize(small, (W + 2 * scale, H + 2 * scale), interpolation=cv2.INTER_CUBIC)[:H, :W]

def rough(cov, seed, var=0.18, dropp=0.035):
    """riso ink: uneven density plus tiny dropouts"""
    dens = 1 - var + var * np.clip(noise(40, seed), 0, 1)
    drop = (np.random.default_rng(seed + 9).random((H, W)) > dropp).astype(np.float32)
    drop = cv2.GaussianBlur(drop, (3, 3), 0)
    return np.clip(cov, 0, 1) * dens * (0.55 + 0.45 * drop)

def blob(cx, cy, rx, ry, seed, wob=0.22, pts=26):
    r = np.random.default_rng(seed)
    ang = np.linspace(0, 2 * np.pi, pts, endpoint=False)
    k = 1 + wob * (r.random(pts) - 0.5) * 2
    k = np.convolve(np.r_[k[-2:], k, k[:2]], np.ones(3) / 3, 'same')[2:-2]
    poly = np.stack([cx + rx * k * np.cos(ang), cy + ry * k * np.sin(ang)], 1).astype(np.int32)
    img = np.zeros((H, W), np.uint8)
    cv2.fillPoly(img, [poly], 255, cv2.LINE_AA)
    img = img.astype(np.float32) / 255
    edge = noise(6, seed + 3)                     # dry-brush edge
    return np.clip(cv2.GaussianBlur(img, (0, 0), 6) * 1.6 - 0.3 - 0.25 * edge, 0, 1) ** 0.7

# ---------------------------------------------------------------- plates
knock = cv2.dilate(S, np.ones((5, 5), np.uint8))

def figure_plates(Sx):
    """character only; returned in canvas coords before misregistration"""
    k = np.clip(LN + halftone(MID * 0.55, 6, 45) * 0.95 + halftone(NV * 0.92, 6, 45), 0, 1)
    peach = SK
    orange = halftone(SKS * 0.9, 8, 75) * SK
    green = halftone(CLS * 0.6, 7, 15) * CL
    lime_hair = halftone(HZ * 0.35, 6, 75)
    return k, peach, orange, green, lime_hair

k, peach, orange, green, lime_hair = figure_plates(S)

# outline ghost: edges of the line plate, loose and green
edges = cv2.Canny((np.clip(1 - LN, 0, 1) * 255).astype(np.uint8), 60, 160).astype(np.float32) / 255
edges = cv2.dilate(edges, np.ones((3, 3), np.uint8))
edges = edges * (noise(30, 5) > 0.35)

def composite(base, plates):
    out = base.copy()
    for cov, col in plates:
        a = cov[..., None]
        out = out * (1 - a * (1 - col))
    return out

def paper_tex(img, seed=1):
    n1 = (np.random.default_rng(seed).random((H, W)) - 0.5) * 0.06
    n2 = (noise(3, seed + 1) - 0.5) * 0.04
    vig = 1 - 0.10 * (((xx - W / 2) / W) ** 2 + ((yy - H / 2) / H) ** 2) * 2
    return np.clip(img * vig[..., None] + (n1 + n2)[..., None], 0, 1)

# ---------------------------------------------------------------- cover
base = np.ones((H, W, 3), np.float32) * PAPER
# backdrop shapes
lime_block = np.zeros((H, W), np.float32); lime_block[40:820, 40:W - 40] = 1
lime_block = np.clip(lime_block * (0.92 + 0.08 * noise(50, 11)), 0, 1)
orange_bl = blob(560, 1250, 470, 560, 21, 0.35)
pink_bl = blob(1180, 1520, 380, 420, 33, 0.3)

bg_lime = rough(lime_block * (1 - shift(knock, -8, 5)), 41)
bg_orange = rough(orange_bl * (1 - shift(knock, 6, -6)), 42)
bg_pink = rough(halftone(pink_bl * 0.55, 12, 30) * (1 - shift(knock, 9, 7)), 43)

# figure fill: paper "white" except where plates print
plates = [
    (bg_lime, LIME), (bg_orange, ORANGE), (bg_pink, PINK),
    (rough(shift(peach, 9, 7), 44), PEACH),
    (rough(shift(orange, 5, -6), 45), ORANGE),
    (rough(shift(green, -8, 5), 46), PINK),
    (rough(shift(lime_hair, -8, 5), 47), LIME),
    (rough(shift(edges, -15, -11), 48) * 0.9, GREEN),
    (rough(k, 49, 0.07, 0.015), BLACK),
]
cover = composite(base, plates)

# ---------------------------------------------------------------- type
def draw_type(arr):
    img = Image.fromarray((arr * 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    def F(sz): return ImageFont.truetype(FONT, sz)
    INTER = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
    def I(sz): return ImageFont.truetype(INTER, sz)
    g8 = tuple(int(c * 255) for c in GREEN)
    bk = tuple(int(c * 255) for c in BLACK)
    or8 = tuple(int(c * 255) for c in ORANGE)
    pa8 = tuple(int(c * 255) for c in PAPER)
    # masthead: outlined, slightly off-register
    mast = 'RESPAWN'
    sz = 400
    while d.textlength(mast, font=F(sz + 10)) < W - 150: sz += 10
    f = F(sz)
    d.text((86, 50), mast, font=f, fill=None, stroke_width=0)
    d.text((70, 34), mast, font=f, fill=(0, 0, 0, 0), stroke_width=9, stroke_fill=g8)
    d.text((1150, 610), 'ISSUE', font=I(64), fill=g8)
    d.text((1150, 676), 'NO.01', font=I(64), fill=g8)
    d.text((88, 640), 'FROM 12 HOURS OF VALORANT', font=I(38), fill=bk)
    d.text((88, 690), 'TO 12 HOURS OF CODE', font=I(38), fill=bk)
    # starburst
    cx, cy, R = 300, 1560, 150
    ang = np.linspace(0, 2 * np.pi, 36, endpoint=False)
    rad = np.where(np.arange(36) % 2 == 0, R, R * 0.78)
    star = [(cx + r * np.cos(a), cy + r * np.sin(a)) for r, a in zip(rad, ang)]
    d.polygon(star, fill=tuple(int(c * 255) for c in GREEN))
    for i, (t, sz) in enumerate([('ORIGIN', 44), ('ISSUE!', 56)]):
        w = d.textlength(t, font=I(sz))
        d.text((cx - w / 2, cy - 60 + i * 52), t, font=I(sz), fill=pa8)
    # barcode sticker
    bx, by = 1270, 1800
    sticker = Image.new('RGBA', (300, 150), or8 + (255,))
    sd = ImageDraw.Draw(sticker)
    x = 16
    r = np.random.default_rng(3)
    while x < 284:
        wbar = int(r.integers(2, 7)); sd.rectangle([x, 14, x + wbar, 100], fill=pa8); x += wbar + int(r.integers(2, 6))
    sd.text((16, 108), 'PRICE: ONE INTERVIEW', font=I(22), fill=pa8)
    sticker = sticker.rotate(-9, expand=True, resample=Image.BICUBIC)
    img.paste(sticker, (bx, by), sticker)

    return np.asarray(img).astype(np.float32) / 255

cover = draw_type(cover)
cover = paper_tex(cover)
Image.fromarray((cover * 255).astype(np.uint8)).save(os.path.join(OUT, 'cover.png'))
bgonly = composite(base, [(rough(lime_block, 41), LIME), (rough(orange_bl, 42), ORANGE), (rough(halftone(pink_bl * 0.55, 12, 30), 43), PINK)])
bgonly = paper_tex(draw_type(bgonly))
Image.fromarray((bgonly * 255).astype(np.uint8)).save(os.path.join(OUT, 'cover_bg.png'))

# ---------------------------------------------------------------- figure cut-out
fig_plates = [
    (rough(shift(peach, 9, 7), 44), PEACH),
    (rough(shift(orange, 5, -6), 45), ORANGE),
    (rough(shift(green, -8, 5), 46), PINK),
    (rough(shift(lime_hair, -8, 5), 47), LIME),
    (rough(shift(edges, -15, -11), 48) * 0.9, GREEN),
    (rough(k, 49, 0.07, 0.015), BLACK),
]
figimg = paper_tex(composite(np.ones((H, W, 3), np.float32) * PAPER, fig_plates), 5)
alpha = np.clip(cv2.dilate(np.maximum.reduce([S, shift(S, -15, -11), shift(S, 9, 7)]), np.ones((7, 7), np.uint8)), 0, 1)
alpha = cv2.GaussianBlur(alpha, (0, 0), 1.2)
ys2, xs2 = np.nonzero(alpha > 0.05)
crop = (xs2.min(), ys2.min(), xs2.max() + 1, ys2.max() + 1)
rgba = np.dstack([figimg, alpha])[crop[1]:crop[3], crop[0]:crop[2]]
Image.fromarray((rgba * 255).astype(np.uint8)).save(os.path.join(OUT, 'figure.png'))
print('done', crop)
