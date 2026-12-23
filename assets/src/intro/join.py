# Joins the boot intro: the clips filmed in the game, then the 3D logo (logo.py) over the bridge at night, with the flash,
# the shockwave, the sparks and the subtitle drawn here.   python3 join.py <film dir> <logo dir> <pricedown.woff> <out dir>
import sys, os, glob, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FILM, LOGO, FONT, OUT = sys.argv[1:5]; W, H = 1280, 720; os.makedirs(OUT, exist_ok=True)
CUT = [('A', 6, 40), ('B', 3, 36), ('C', 0, 28), ('D', 6, 26), ('E', 2, 34)] # clip, first frame, frames
HIT, TAGS = 12, (24, 30, 36); BAR = 54
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); vig = 1 - .42 * np.clip(np.hypot((xx - W / 2) / W, (yy - H / 2) / H) * 1.25 - .25, 0, 1) ** 1.6; vig = vig[..., None]
load = lambda p: np.asarray(Image.open(p).convert('RGB'), np.float32) / 255
def zoom(im, k, dx=0, dy=0):
    w, h = im.size; cw, ch = w / k, h / k; x, y = (w - cw) / 2 + dx, (h - ch) / 2 + dy
    return im.resize((W, H), Image.BICUBIC, box=(max(0, x), max(0, y), min(w, x + cw), min(h, y + ch)))
def out(n, a, bars=1):
    a = np.clip(a, 0, 1); a = a * a * (3 - 2 * a) * .35 + a * .65; a = a * vig
    b = int(BAR * bars); a[:b] = 0; a[H - b:] = 0
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{n:04d}.png')
ONLY = os.environ.get('ONLY') # (a look at every 9th frame)
n = 0
for ci, (c, f0, cnt) in enumerate(CUT):
    fs = sorted(glob.glob(f'{FILM}/{c}/*.jpg'))
    for i in range(cnt):
        if ONLY and n % 9: n += 1; continue
        im = Image.open(fs[min(len(fs) - 1, f0 + i)]).convert('RGB'); p = max(0, 1 - i / 4) if ci else 0
        a = np.asarray(zoom(im, (1.10 if c == 'C' else 1.015) + .07 * p * p + i * .0006, 0, -28 if c == 'C' else 0), np.float32) / 255
        a = a * (1 + 1.4 * p * p) + .10 * p # (every cut lands with a small punch in and a flash)
        if ci == 0: a = a * min(1, (i + 1) / 10)
        if c == 'E': k = max(0, (i - (cnt - 7)) / 6); a = a * (1 + 2.5 * k) + k * k * .9 # (the fireball whites out into the logo)
        out(n, a); n += 1
# ---- the logo
plate = Image.open(sorted(glob.glob(f'{FILM}/P/*.jpg'))[0]).convert('RGB'); far = plate.filter(ImageFilter.GaussianBlur(2.2))
random.seed(11); S = []
def burst(f, x, y, cnt, sp):
    for _ in range(cnt):
        a = random.uniform(0, math.tau); v = sp * random.uniform(.15, 1) ** .8; S.append((f, x + math.cos(a) * random.uniform(0, 90), y + math.sin(a) * random.uniform(0, 80), math.cos(a) * v, math.sin(a) * v * .8 - 120, random.uniform(.35, 1.35), random.uniform(1, 2.6)))
burst(HIT, 770, 330, 330, 1500)
for f, (x, y) in zip(TAGS, ((520, 285), (450, 360), (520, 435))): burst(f, x, y, 70, 800)
def sparks(f):
    im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
    for f0, x, y, vx, vy, life, w in S:
        t = (f - f0) / 30
        if t < 0 or t > life: continue
        def at(t): t = max(0, t); k = (1 - math.exp(-2.6 * t)) / 2.6; return x + vx * k, y + vy * k + 420 * t * t
        q = 1 - t / life; c = (int(255 * min(1, q * 1.6)), int(205 * q ** .8), int(110 * q * q)); d.line([at(t - .035), at(t + .006)], fill=c, width=max(1, round(w * (.5 + q))))
    a = np.asarray(im, np.float32) / 255; g = np.asarray(im.filter(ImageFilter.GaussianBlur(5)), np.float32) / 255; return a * 1.2 + g * 1.7
font = ImageFont.truetype(FONT, 27); SUB = 'QUAD CITIES  -  IOWA / ILLINOIS'.lower(); logos = sorted(glob.glob(f'{LOGO}/l*.png')); embers = [(random.uniform(0, W), random.uniform(0, H + 300), random.uniform(25, 90), random.uniform(0, 6), random.uniform(1, 2.4)) for _ in range(70)]
CX, CY = 640, 345; r = np.hypot(xx - CX, (yy - CY) * 1.15); ang = np.arctan2(yy - CY, xx - CX)
gain = None
num = [int(os.path.basename(p)[1:5]) for p in logos]
for f in range(num[-1] + 1):
    if ONLY and f % 9 != 3: n += 1; continue
    dt = (f - HIT) / 30; sh = max(0, 1 - max(0, dt) / .5) if dt >= 0 else 0; sh += sum(.35 * max(0, 1 - (f - t) / 6) for t in TAGS if f >= t); jx, jy = random.uniform(-1, 1) * 16 * sh, random.uniform(-1, 1) * 12 * sh
    a = np.asarray(zoom(far, 1.10 + f * .0007, jx, jy), np.float32) / 255; lit = 0 if f < HIT else math.exp(-dt * 2.2)
    a = a * (.62 + .5 * lit) # the bridge at night, lit up by the hit
    glow = np.exp(-(r / 330) ** 2)[..., None] * np.array([1, .62, .2], np.float32); rays = (.5 + .5 * np.sin(ang * 14 + f * .012)) * (.5 + .5 * np.sin(ang * 9 - f * .017)) * np.exp(-r / 420) * (r > 30)
    on = min(1, max(0, dt * 3)); a = a + glow * (.16 * on + .9 * lit) + rays[..., None] * np.array([1, .7, .3], np.float32) * (.16 * on + .5 * lit)
    if 0 <= dt < .75: R = 90 + 1500 * dt ** .75; a = a + (np.exp(-((r - R) / (10 + 40 * dt)) ** 2) * (1 - dt / .75) ** 1.5)[..., None] * np.array([1, .86, .6], np.float32) * .9
    L = Image.open(logos[min(range(len(num)), key=lambda i: abs(num[i] - f))]); k = min(1, max(0, (f - 37) / 26)); k = k * k * (3 - 2 * k); SC = 1 - .15 * k; lw, lh = int(W * SC), int(H * SC); C_ = Image.new('RGBA', (W, H)); C_.paste(L.resize((lw, lh), Image.LANCZOS), ((W - lw) // 2, int(360 - 32 * k) - lh // 2)); l = np.array(C_, np.float32) / 255; al = l[..., 3:]
    if f >= HIT + 4: m = float((l[..., :3].mean(2) * al[..., 0]).sum() / max(1, al.sum())); g = min(2.0, max(1, .40 / max(.01, m))); gain = g if gain is None else gain + (g - gain) * .15; l[..., :3] *= gain # (the gold keeps its shine once the light has swept by)
    hot = np.asarray(Image.fromarray((np.clip((l[..., :3] - .82) * 4, 0, 1) * al * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
    shd = np.asarray(Image.fromarray((al[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(16)), np.float32)[..., None] / 255; shd = np.roll(shd, (14, 8), (0, 1))
    a = a * (1 - .6 * shd); a = a * (1 - al) + l[..., :3] * al; a = a + hot * np.array([1, .85, .55], np.float32) * .55 + sparks(f)
    e = Image.new('RGB', (W, H)); d = ImageDraw.Draw(e)
    if f > HIT:
        for x, y, v, ph, s in embers: t = f / 30; X = x + 24 * math.sin(t * 1.4 + ph); Y = (y - v * t) % (H + 40); d.ellipse([X - s, Y - s, X + s, Y + s], fill=(255, 150, 50))
        E_ = np.asarray(e, np.float32) / 255; a = a + (E_ * .8 + np.asarray(e.filter(ImageFilter.GaussianBlur(4)), np.float32) / 255 * 1.2) * min(1, dt)
    x = W / 2 - font.getlength(SUB) / 2 - len(SUB) * 2; T = Image.new('RGB', (W, H)); d = ImageDraw.Draw(T)
    for i, ch in enumerate(SUB):
        k = min(1, max(0, (f - 50 - i * .8) / 7)); k = 1 - (1 - k) ** 3
        if k > 0: d.text((x, 623 + (1 - k) * 16), ch, font=font, fill=tuple(int(v * k) for v in (246, 207, 82)))
        x += font.getlength(ch) + 4
    t_ = np.asarray(T, np.float32) / 255; a = a * (1 - t_.max(2, keepdims=True)) + t_
    fl = max(0, 1 - f / 5) * .9 + (max(0, 1 - dt / .33) ** 1.6 if dt >= 0 else 0) + sum(.10 * max(0, 1 - (f - t) / 3) for t in TAGS if f >= t); a = a + fl * np.array([1, .95, .84], np.float32)
    out(n, a); n += 1
print(n, 'frames')
