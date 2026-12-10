"""Build the flat ./assets/ set named exactly as hansen-bell-build-spec.txt section 1.
Reads the earlier pipeline output (assets/bg, assets/cg, assets/chars) + images/, writes assets/*.
Stand-ins (flagged): bg-corridor-blue and bg-courtyard-dawn are color grades of existing frames,
cg-music-box is a drawn placeholder. Replace them with generated art when ready.
"""
import os, shutil, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter

ROOT = '/Users/yanai/Desktop/jlmgamejam/'
A, I, OUT = ROOT + 'assets/', ROOT + 'images/', ROOT + 'assets_flat/'
os.makedirs(OUT, exist_ok=True)
cp = lambda src, dst: (shutil.copy(A + src, OUT + dst), print('copy', dst))
def jpg(im, dst, q=88): im.convert('RGB').save(OUT + dst, quality=q, optimize=True); print('wrote', dst, im.size)
def portrait(im, cx):
    w = round(im.height * 2 / 3); x0 = int(min(max(cx - w / 2, 0), im.width - w)); return im.crop((x0, 0, x0 + w, im.height))

# ---------------- backgrounds ----------------
cp('bg/gate.jpg', 'bg-facade.jpg'); cp('bg/gate-sky.jpg', 'bg-facade-sky.jpg')
cp('bg/gate-skymask.png', 'bg-facade-skymask.png'); cp('bg/gate-stars.png', 'bg-facade-stars.png')
cp('bg/corridor-warm.jpg', 'bg-corridor-amber.jpg')
cp('bg/courtyard-warm.jpg', 'bg-courtyard-amber.jpg'); cp('bg/courtyard-warm-sky.jpg', 'bg-courtyard-amber-sky.jpg')
cp('bg/courtyard-warm-skymask.png', 'bg-courtyard-skymask.png')
cp('bg/courtyard-blue.jpg', 'bg-courtyard-blue.jpg'); cp('bg/courtyard-blue-sky.jpg', 'bg-courtyard-blue-sky.jpg')
cp('bg/cistern.jpg', 'bg-cistern-amber.jpg'); cp('bg/cistern-shine.jpg', 'bg-cistern-amber-shine.jpg')

def grade(im, shadow, high, gamma=1.0, lift=0.0):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    L = (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2])
    L = np.clip(lift + (1 - lift) * L, 0, 1) ** gamma
    s, h = np.array(shadow, np.float32) / 255, np.array(high, np.float32) / 255
    out = s + (h - s) * L[..., None]
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))

# STAND-IN: cold night grade of the warm corridor (lamps read as cold, dimmer)
jpg(grade(Image.open(A + 'bg/corridor-warm.jpg'), (4, 10, 22), (150, 188, 222), gamma=1.25), 'bg-corridor-blue.jpg')
# STAND-IN: dawn grade of the lamps-off courtyard, sky lifted to pale pink
blue = Image.open(A + 'bg/courtyard-blue.jpg')
dawn = grade(blue, (62, 56, 70), (246, 226, 218), gamma=0.85, lift=0.12)
sky = Image.open(A + 'bg/courtyard-warm-skymask.png').filter(ImageFilter.GaussianBlur(12))
pink = Image.new('RGB', dawn.size, (238, 200, 196))
dawn = Image.composite(Image.blend(dawn, pink, 0.55), dawn, sky)
jpg(dawn, 'bg-courtyard-dawn.jpg')

# Ward: chandelier as its own layer (sways), base inpainted underneath
ward = np.asarray(Image.open(A + 'bg/doctor_room.jpg').convert('RGB'))
lum = cv2.cvtColor(ward, cv2.COLOR_RGB2GRAY)
m = np.zeros(lum.shape, np.uint8)
for box in [(slice(170, 352), slice(380, 500)), (slice(0, 175), slice(437, 455))]:   # body, then the chain only
    m[box] = (lum[box] < 95).astype(np.uint8) * 255
# keep only the ironwork connected to the chain (drops arch lines behind it)
n, lab = cv2.connectedComponents(cv2.dilate(m, np.ones((3, 3), np.uint8)))
keep = {lab[y, x] for y in range(0, 345, 3) for x in range(440, 452) if lab[y, x]}
m = np.where(np.isin(lab, list(keep)), m, 0).astype(np.uint8)
for (x0, y0, x1, y1) in [(392, 228, 408, 268), (474, 228, 492, 268)]: m[y0:y1, x0:x1] = 255   # candle flames
m = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=2)
m[:, :378] = 0; m[:, 502:] = 0; m[352:] = 0
layer = np.dstack([ward, cv2.GaussianBlur(m, (3, 3), 0)])
Image.fromarray(layer, 'RGBA').save(OUT + 'bg-ward-amber-chandelier.png', optimize=True); print('wrote bg-ward-amber-chandelier.png')
base = cv2.inpaint(cv2.cvtColor(ward, cv2.COLOR_RGB2BGR), cv2.dilate(m, np.ones((5, 5), np.uint8), iterations=2), 9, cv2.INPAINT_TELEA)
jpg(Image.fromarray(cv2.cvtColor(base, cv2.COLOR_BGR2RGB)), 'bg-ward-amber.jpg')

# ---------------- sprites (transparent PNG; spec names) ----------------
for who in ['miriam', 'lev', 'lorenz']:
    for f in sorted(os.listdir(A + f'chars/{who}')):
        cp(f'chars/{who}/{f}', f'sprite-{who}-{f}')

# ---------------- CGs ----------------
cp('cg/cg-lev-hands.jpg', 'cg-lev-hands.jpg'); cp('cg/cg-lev-hands-loose.jpg', 'cg-lev-hands-loose.jpg')
cp('cg/cg-lev-moon.jpg', 'cg-lev-moon.jpg'); cp('cg/cg-lorenz-rattled.jpg', 'cg-lorenz-rattled.jpg')
cp('cg/cg-ending1-almost.jpg', 'cg-ending1-almost.jpg'); cp('cg/cg-ending2-page.jpg', 'cg-ending2-page.jpg')
cp('cg/cg-ending2-harvest.jpg', 'cg-harvest-rip.jpg'); cp('cg/cg-ending3-kiss.jpg', 'cg-ending3-kiss.jpg')
page = Image.open(A + 'cg/cg-ending2-page.jpg')
jpg(page.crop((82, 1841, 824, 2496)), 'cg-ending2-herface.jpg')
jpg(page.crop((874, 1841, 1580, 2496)), 'cg-ending2-hisface.jpg')
jpg(portrait(Image.open(I + 'lev-sitting-hands.png').convert('RGB'), 560), 'cg-meet-lev.jpg')

# Music box: the real art (closed + opened, same frame) when present; otherwise the drawn stand-in below
if os.path.exists(I + 'opened-music-box.png'):
    jpg(portrait(Image.open(I + 'opened-music-box.png').convert('RGB'), 495), 'cg-music-box.jpg', 90)
    jpg(portrait(Image.open(I + 'closed music box.png').convert('RGB'), 495), 'cg-music-box-closed.jpg', 90)
    raise SystemExit
# STAND-IN: music box, ink + screentone + amber, drawn
W, H = 1000, 1500
im = Image.new('RGB', (W, H), (20, 14, 8)); d = ImageDraw.Draw(im)
for r in range(700, 0, -8):   # warm pool of light
    c = int(18 + 150 * (1 - r / 700) ** 2); d.ellipse((500 - r, 900 - r * 0.8, 500 + r, 900 + r * 0.8), fill=(c, int(c * .72), int(c * .4)))
ink = (14, 10, 6); brass = (196, 150, 82); brass_d = (120, 84, 38)
d.polygon([(220, 880), (780, 880), (840, 1120), (160, 1120)], fill=brass_d, outline=ink, width=8)          # box front
d.polygon([(220, 880), (780, 880), (740, 820), (260, 820)], fill=(150, 108, 52), outline=ink, width=6)      # box top rim
d.polygon([(260, 820), (740, 820), (700, 420), (300, 420)], fill=(90, 60, 28), outline=ink, width=8)       # open lid
d.rectangle((330, 470, 670, 780), outline=brass, width=5)                                                  # lid inlay
d.rounded_rectangle((300, 836, 700, 872), radius=16, fill=brass, outline=ink, width=5)                    # cylinder
rng = np.random.default_rng(3)
for _ in range(90): x = rng.integers(312, 690); y = rng.integers(842, 866); d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=ink)
for x in range(330, 680, 14): d.line((x, 875, x + 4, 905), fill=(230, 200, 140), width=4)                  # comb teeth
d.ellipse((770, 940, 830, 1000), fill=brass, outline=ink, width=6); d.line((800, 970, 880, 940), fill=ink, width=10)  # key
tone = Image.new('L', (W, H), 255); td = ImageDraw.Draw(tone)
for y in range(0, H, 9):
    for x in range((y // 9) % 2 * 4, W, 9): td.ellipse((x, y, x + 2.4, y + 2.4), fill=200)
im = Image.composite(im, Image.blend(im, Image.new('RGB', (W, H), (0, 0, 0)), 0.25), tone)
jpg(im.filter(ImageFilter.SMOOTH), 'cg-music-box.jpg')
print('done')
