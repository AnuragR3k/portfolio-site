"""Valorant lobby screenshot -> riso screen plates for the game panel.
lobby_screen(P, quad, src_path) returns a list of (coverage, colour) plates in P's canvas."""
import numpy as np, cv2
from PIL import Image, ImageDraw
from rlib import F, LIME, GREEN, ORANGE, PINK, BLACK, PAPER

def clean_source(path):
    im = cv2.cvtColor(cv2.imread(path, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
    m = np.zeros(im.shape[:2], np.uint8)
    cv2.circle(m, (32, 391), 22, 255, -1)          # image-search lens badge, not part of the game
    cv2.rectangle(m, (256, 49), (468, 79), 255, -1)  # promo banner (the hours counter sits here instead)
    im = cv2.inpaint(im, m, 9, cv2.INPAINT_TELEA)
    im = im[0:408, 0:724]                           # drop the side social bar and chat line
    S = cv2.resize(im, (im.shape[1] * 2, im.shape[0] * 2), interpolation=cv2.INTER_CUBIC)
    pim = Image.fromarray(S); d = ImageDraw.Draw(pim)
    # crisp party slots and plus signs
    for (x0, y0, x1, y1) in ((142, 131, 219, 346), (225, 121, 309, 346), (416, 121, 500, 346), (506, 131, 583, 346)):
        d.rectangle([x0 * 2, y0 * 2, x1 * 2, y1 * 2], outline=(150, 168, 184), width=3)
    for (cx, cy) in ((180, 210), (266, 209), (457, 209), (544, 210)):
        cx, cy = cx * 2, cy * 2
        d.rectangle([cx - 12, cy - 12, cx + 12, cy + 12], fill=(30, 50, 66))
        d.line([(cx - 9, cy), (cx + 9, cy)], fill=(225, 232, 238), width=4)
        d.line([(cx, cy - 9), (cx, cy + 9)], fill=(225, 232, 238), width=4)
    # re-letter the two words that must read at panel size
    d.rectangle([614, 748, 834, 798], fill=(226, 64, 72))
    f = F(34); w = d.textlength('START', font=f); d.text((724 - w / 2, 756), 'START', font=f, fill=(250, 246, 236))
    d.rectangle([672, 4, 782, 50], fill=(24, 40, 56))
    f = F(30); w = d.textlength('PLAY', font=f); d.text((727 - w / 2, 10), 'PLAY', font=f, fill=(236, 240, 244))
    return np.asarray(pim).astype(np.float32) / 255

def lobby_screen(P, quad, path):
    S = clean_source(path)
    h, w = S.shape[:2]
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(quad))
    Wp = cv2.warpPerspective(S, M, (P.W, P.H), flags=cv2.INTER_CUBIC, borderValue=0)
    inside = cv2.warpPerspective(np.ones((h, w), np.float32), M, (P.W, P.H), flags=cv2.INTER_LINEAR)
    L = cv2.cvtColor(Wp, cv2.COLOR_RGB2GRAY)
    r, g, b = Wp[..., 0], Wp[..., 1], Wp[..., 2]
    sat = Wp.max(-1) - Wp.min(-1)
    th = cv2.morphologyEx(L, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    lowsat = np.clip((0.3 - sat) / 0.15, 0, 1)
    light = np.clip(np.maximum((th - 0.05) / 0.12, (L - 0.5) / 0.2 * lowsat), 0, 1)
    light = cv2.GaussianBlur(light, (0, 0), 0.8)
    paper = np.clip((L - 0.68) / 0.12, 0, 1) * np.clip((0.35 - sat) / 0.2, 0, 1)   # white text and icons
    red = np.clip((r - np.maximum(g, b) - 0.22) / 0.12, 0, 1)
    red = cv2.GaussianBlur(red, (0, 0), 1.0)
    dark_g = np.clip((0.78 - L) / 0.5, 0, 1) * 0.92 * (1 - light) * (1 - red)
    dark_k = np.clip((0.3 - L) / 0.22, 0, 1) * 0.7 * (1 - light) * (1 - red)
    return inside, [
        (P.rough(P.shift(inside, -8, 6) * (1 - paper), 21), LIME),
        (P.rough(P.halftone(dark_g * inside, 7, 45), 22), GREEN),
        (P.rough(P.halftone(dark_k * inside, 6, 15), 23), BLACK),
        (P.rough(P.shift(red, 3, -2) * (1 - paper) * inside, 24), ORANGE),
    ]
