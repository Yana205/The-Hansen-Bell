import glob, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
A = '/Users/yanai/Desktop/jlmgamejam/assets/'

def texture(img, sky, name):
    a = np.asarray(img.convert('RGB')); tex = a.copy()
    for y in range(a.shape[0]):
        xs = np.where(sky[y])[0]
        if len(xs) < 8: continue
        row = a[y, xs]; reps = int(np.ceil(a.shape[1] / len(xs)))
        tex[y] = np.concatenate([row, row[::-1]] * reps)[: a.shape[1]]
    ymax = int(np.where(sky.any(axis=1))[0].max()) + 4
    t = Image.fromarray(tex[:ymax]); s = Image.new('RGB', (t.width * 2, t.height))
    s.paste(t, (0, 0)); s.paste(t.transpose(Image.FLIP_LEFT_RIGHT), (t.width, 0))
    s.save(A + f'bg/{name}-sky.jpg', quality=85, optimize=True); print('sky', name, s.size)

# 3) gate: sky = blue-dominant (trees are green-dark), connected to the top edge
g = Image.open(A + 'bg/gate.jpg'); a = np.asarray(g).astype(np.int16)
r, gg, b = a[..., 0], a[..., 1], a[..., 2]; lum = 0.299 * r + 0.587 * gg + 0.114 * b
cand = (b > gg + 6) & (b > r + 6) & (lum < 110); cand[int(g.height * 0.2):] = False; cand[int(g.height * 0.16):, int(g.width * 0.33):int(g.width * 0.8)] = False
cand = nd.binary_opening(cand, iterations=2); lab, n = nd.label(cand)
top = set(lab[:6].ravel()) - {0}; sky = nd.binary_fill_holes(nd.binary_closing(np.isin(lab, list(top)), iterations=3))
Image.fromarray((sky * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5)).save(A + 'bg/gate-skymask.png')
texture(g, sky, 'gate')
# re-scatter stars inside the new mask
rng = np.random.default_rng(7); st = Image.new('RGBA', g.size, (0, 0, 0, 0)); px = st.load()
ys, xs = np.where(sky)
for i in rng.choice(len(xs), 46, replace=False):
    x, y = xs[i], ys[i]; px[x, y] = (235, 245, 255, 255)
    for dx, dy in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
        if 0 <= x + dx < g.width and 0 <= y + dy < g.height: px[x + dx, y + dy] = (235, 245, 255, 110)
st.save(A + 'bg/gate-stars.png', optimize=True)
Image.fromarray((sky * 255).astype(np.uint8)).save('/private/tmp/claude-502/s/829050990770/scratchpad/gatesky_preview.png')
