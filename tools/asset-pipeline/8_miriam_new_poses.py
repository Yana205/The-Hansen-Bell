import numpy as np
from PIL import Image
from scipy import ndimage as nd
from rembg import remove, new_session
I = '/Users/yanai/Desktop/jlmgamejam/images/'; A = '/Users/yanai/Desktop/jlmgamejam/assets/'
s = new_session('isnet-anime', providers=['CPUExecutionProvider'])
im = Image.open(I + 'miriam-looking-pose.jpeg').convert('RGB'); im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
out = remove(im, session=s, post_process_mask=True)
a = np.asarray(out.getchannel('A')).astype(np.float32)
lab, n = nd.label(a > 20)                                  # keep the figure, drop specks
if n > 1:
    sizes = nd.sum(np.ones_like(a), lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, v in enumerate(sizes) if v >= sizes.max() * 0.02])
    a = a * nd.binary_dilation(keep, iterations=2)
r = 16; rx = np.clip(np.arange(a.shape[1]) / r, 0, 1); ry = np.clip(np.arange(a.shape[0]) / r, 0, 1)
a *= np.minimum(rx, rx[::-1])[None, :] * ry[:, None]      # soften edges cut by the frame; bottom stays hard
out.putalpha(Image.fromarray(a.astype(np.uint8)))
out = out.crop(out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
out.save(A + 'sprite-miriam-looking.png', optimize=True); print('sprite', out.size)
cg = Image.open(I + 'miriam-kiss-cry-lev.jpeg').convert('RGB'); w = round(cg.height * 2 / 3); x0 = int(min(max(1213 - w / 2, 0), cg.width - w))
cg.crop((x0, 0, x0 + w, cg.height)).save(A + 'cg-miriam-tears-lev.jpg', quality=88, optimize=True); print('cg', w, cg.height)
bg = Image.new('RGBA', out.size, (200, 40, 160, 255)); bg.alpha_composite(out); bg.convert('RGB').resize((out.width * 500 // out.height, 500)).save('lookprev.jpg')

# The looking pose is drawn on a diagonal: soften the old picture edges, rotate it upright (26° clockwise),
# then cut the bottom flat where the figure is still at least 70% of its widest row, so it stands like a bust.
src = Image.open(A + 'sprite-miriam-looking.png'); a = np.asarray(src.getchannel('A')).astype(np.float32)
H, W = a.shape; R = 70
ry = np.clip(np.arange(H) / R, 0, 1) ** 1.5; rx = np.clip(np.arange(W) / R, 0, 1) ** 1.5
a *= ry[:, None] * np.minimum(rx, rx[::-1])[None, :]
src.putalpha(Image.fromarray(a.astype(np.uint8)))
r = src.rotate(-26, resample=Image.BICUBIC, expand=True); r = r.crop(r.getchannel('A').getbbox())
m = np.asarray(r.getchannel('A')) > 40; widths = m.sum(axis=1)
ybot = max(y for y in range(m.shape[0]) if widths[y] >= widths.max() * 0.70)
r = r.crop((0, 0, r.width, ybot)); r = r.crop(r.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
r.save(A + 'sprite-miriam-looking.png', optimize=True); print('upright', r.size)
