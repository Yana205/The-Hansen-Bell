"""Slice, cut out and crop every image in images/ into assets/ for the engine."""
import os, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
from rembg import remove, new_session

I = '/Users/yanai/Desktop/jlmgamejam/images/'
A = '/Users/yanai/Desktop/jlmgamejam/assets/'
SESSION = new_session('isnet-anime', providers=['CPUExecutionProvider'])
for d in ['bg', 'cg', 'chars/lev', 'chars/miriam', 'chars/lorenz']: os.makedirs(A + d, exist_ok=True)
open_ = lambda f: Image.open(I + f).convert('RGB')

def save_jpg(im, path, q=90): im.convert('RGB').save(A + path, quality=q, optimize=True); print('wrote', path, im.size)

def portrait(im, cx):
    """2:3 crop of full height centered on x=cx (px), clamped."""
    w = round(im.height * 2 / 3); x0 = int(min(max(cx - w / 2, 0), im.width - w))
    return im.crop((x0, 0, x0 + w, im.height)), x0

def crop23(im, box):
    """Expand box (x0,y0,x1,y1) to 2:3 around its center, clamped."""
    x0, y0, x1, y1 = box; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    h = max(y1 - y0, (x1 - x0) * 1.5); w = h * 2 / 3
    h = min(h, im.height); w = min(w, im.width, h * 2 / 3); h = w * 1.5
    x = min(max(cx - w / 2, 0), im.width - w); y = min(max(cy - h / 2, 0), im.height - h)
    return im.crop((int(x), int(y), int(x + w), int(y + h)))

def up(im, minh=1500):
    return im if im.height >= minh else im.resize((round(im.width * minh / im.height), minh), Image.LANCZOS)

# ---------------- backgrounds: portrait crop + sky layer ----------------
def sky_layers(crop, name, max_y_frac=0.45):
    a = np.asarray(crop).astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    cand = (b >= r) & (lum < 120)
    cand[int(crop.height * max_y_frac):] = False
    cand = nd.binary_opening(cand, iterations=2)
    lab, n = nd.label(cand)
    top = set(lab[0][lab[0] > 0]) | set(lab[:6].ravel()[lab[:6].ravel() > 0])
    sky = np.isin(lab, list(top))
    sky = nd.binary_closing(sky, iterations=4)
    sky = nd.binary_fill_holes(sky)
    mask = Image.fromarray((sky * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5))
    mask.save(A + f'bg/{name}-skymask.png', optimize=True)
    # texture: each sky row's own pixels tiled across the row, then mirrored for a seamless loop
    tex = a.copy().astype(np.uint8)
    for y in range(a.shape[0]):
        xs = np.where(sky[y])[0]
        if len(xs) < 8: continue
        row = a[y, xs]; reps = int(np.ceil(a.shape[1] / len(xs)))
        tex[y] = np.concatenate([row, row[::-1]] * reps)[: a.shape[1]].astype(np.uint8)
    ymax = int(np.where(sky.any(axis=1))[0].max()) + 4 if sky.any() else 10
    t = Image.fromarray(tex[:ymax])
    seam = Image.new('RGB', (t.width * 2, t.height)); seam.paste(t, (0, 0)); seam.paste(t.transpose(Image.FLIP_LEFT_RIGHT), (t.width, 0))
    save_jpg(seam, f'bg/{name}-sky.jpg', 85)
    print(name, 'sky px', int(sky.sum()), 'sky bottom', ymax)
    return sky, ymax

def glow_layer(crop, name, color=(255, 190, 110)):
    a = np.asarray(crop).astype(np.int16); r, b = a[..., 0], a[..., 2]
    lum = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    m = np.clip((lum - 150) / 70, 0, 1) * ((r - b) > 25)
    m = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))
    g = Image.new('RGBA', crop.size, color + (0,)); g.putalpha(m); g.save(A + f'bg/{name}-glow.png', optimize=True)

def stars_layer(crop, sky, ymax, name, n=46, seed=7):
    rng = np.random.default_rng(seed)
    st = Image.new('RGBA', crop.size, (0, 0, 0, 0)); px = st.load()
    ys, xs = np.where(sky[:ymax])
    for i in rng.choice(len(xs), min(n, len(xs)), replace=False):
        x, y = xs[i], ys[i]; s = rng.choice([1, 1, 1, 2])
        for dx in range(-s, s + 1):
            for dy in range(-s, s + 1):
                if 0 <= x + dx < crop.width and 0 <= y + dy < crop.height and abs(dx) + abs(dy) <= s:
                    px[x + dx, y + dy] = (235, 245, 255, 255 if dx == dy == 0 else 120)
    st.save(A + f'bg/{name}-stars.png', optimize=True)

court_x = 650                                  # paving fills the lower third on the right side of the frame
warm, x0 = portrait(open_('bg-courtyard-amber.png'), court_x)
blue, _ = portrait(open_('bg-courtyard-nolight.png'), court_x)   # identical crop: warm<->blue swap has zero jump
save_jpg(warm, 'bg/courtyard-warm.jpg'); save_jpg(blue, 'bg/courtyard-blue.jpg')
sky, ymax = sky_layers(warm, 'courtyard-warm'); glow_layer(warm, 'courtyard-warm')
sky_layers(blue, 'courtyard-blue')

corr, _ = portrait(open_('bg-corridor-amber.png'), 470)        # centered on the far doorway
save_jpg(corr, 'bg/corridor-warm.jpg')
lamp = open_('bg-corridor-amber.png').crop((440, 0, 700, 390))  # hanging lamp close-up
save_jpg(up(lamp, 1500), 'cg/cg-corridor-lamp.jpg')

gate, gx0 = portrait(open_('gate.png'), 470)
save_jpg(gate, 'bg/gate.jpg')
gsky, gy = sky_layers(gate, 'gate', 0.4); stars_layer(gate, gsky, gy, 'gate')
print('gate crop x0', gx0, 'courtyard crop x0', x0)

# ---------------- CGs (full-screen takeovers, backgrounds kept) ----------------
hold = open_('Dr-lorenz-rips-miriam-heart-lastpanel.jpeg')        # 1664x2496, already 2:3
save_jpg(hold, 'cg/cg-ending2-harvest.jpg')
save_jpg(up(crop23(hold, (430, 560, 990, 1200))), 'cg/cg-ending2-face.jpg')
save_jpg(up(crop23(hold, (40, 1180, 560, 1880))), 'cg/cg-ending2-claw.jpg')
save_jpg(open_('Gemini_Generated_Image_8sr0ah8sr0ah8sr0.jpeg'), 'cg/cg-ending2-page.jpg')
kiss3 = open_('miriam-lev-kiss-profile.png'); save_jpg(portrait(kiss3, 700)[0], 'cg/cg-ending3-kiss.jpg')
alm = open_('miriam-lorenz-kiss.jpeg'); save_jpg(portrait(alm, 1000)[0], 'cg/cg-ending1-almost.jpg')

moon = open_('lev-closeup-hands.png')
MOON = {'tl': (0, 0, 509, 509), 'tr': (515, 0, 1024, 509), 'bl': (0, 515, 509, 1024), 'br': (515, 515, 1024, 1024)}
strip = open_('lev-sitting-panel.png')
STRIP = [(0, 0, 253, 1024), (258, 0, 510, 1024), (514, 0, 765, 1024), (770, 0, 1024, 1024)]
save_jpg(up(moon.crop(MOON['tl'])), 'cg/cg-lev-moon.jpg')
save_jpg(up(moon.crop(MOON['br'])), 'cg/cg-lev-hands.jpg')
save_jpg(up(strip.crop(STRIP[3])), 'cg/cg-lev-hands-loose.jpg')
rat = Image.open(I + 'lorenz panel.png').convert('RGB').crop((386, 390, 950, 638))
save_jpg(up(rat, 900), 'cg/cg-lorenz-rattled.jpg')

# ---------------- sprites (transparent PNG) ----------------
def cut(im):
    out = remove(im, session=SESSION, post_process_mask=True)
    a = np.asarray(out.getchannel('A')).astype(np.float32)
    r = 16; rx = np.clip(np.arange(a.shape[1]) / r, 0, 1); ry = np.clip(np.arange(a.shape[0]) / r, 0, 1)
    a *= np.minimum(rx, rx[::-1])[None, :] * ry[:, None]        # soften frame-cut edges, bottom stays hard
    out.putalpha(Image.fromarray(a.astype(np.uint8)))
    return out

def bbox(im): return im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()

def save_png(im, path, box=None):
    im = im.crop(box or bbox(im)); im.save(A + path, optimize=True); print('wrote', path, im.size)

# Lev neutral (light) / night (dark): same pose, cropped with one shared box so the swap doesn't jump
ln, ld = cut(open_('lev-sitting-hands.png')), cut(open_('lev.png'))
b1, b2 = bbox(ln), bbox(ld); shared = (min(b1[0], b2[0]), min(b1[1], b2[1]), max(b1[2], b2[2]), max(b1[3], b2[3]))
save_png(ln, 'chars/lev/neutral.png', shared); save_png(ld, 'chars/lev/night.png', shared)
save_png(cut(up(strip.crop(STRIP[0]), 1024)), 'chars/lev/sitting.png')
save_png(cut(up(strip.crop(STRIP[1]), 1024)), 'chars/lev/smile-alt.png')
save_png(cut(up(strip.crop(STRIP[2]), 1024)), 'chars/lev/warning.png')
save_png(cut(up(moon.crop(MOON['tr']), 1024)), 'chars/lev/smile.png')
save_png(cut(up(moon.crop(MOON['bl']), 1024)), 'chars/lev/talk.png')

w = Image.open(I + 'miriam-closeup-expression.jpeg').convert('RGB'); w = w.resize((1600, round(w.height * 1600 / w.width)), Image.LANCZOS)
save_png(cut(w), 'chars/miriam/wistful.png')
