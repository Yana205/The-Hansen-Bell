import numpy as np, os
from PIL import Image, ImageDraw
OUT = '/Users/yanai/Desktop/jlmgamejam/assets/chars/'
MAP = {'miriam/neutral': 'm1', 'miriam/melancholy': 'm2', 'miriam/teary': 'm3', 'miriam/crying': 'm4',
       'lorenz/standing': 'l_full', 'lorenz/smile': 'l_tr', 'lorenz/cold': 'l_bot', 'lorenz/tender': 'l_mid', 'lorenz/shadow': 'l_tm'}
for name, src in MAP.items():
    im = Image.open(f'cut/{src}.png').convert('RGBA')
    if src == 'l_tm':   # drop the stone pillar on the right
        im = im.crop((0, 0, 236, im.height))
    if src == 'l_mid':  # drop the screentone burst behind him
        a = im.getchannel('A'); d = ImageDraw.Draw(a)
        d.polygon([(0, 0), (236, 0), (228, 40), (215, 95), (200, 125), (140, 140), (85, 160), (60, 185), (50, 248), (0, 248)], fill=0)
        im.putalpha(a)
    a = np.asarray(im.getchannel('A')).astype(np.float32)
    # soften edges where the panel frame cut the figure (top/left/right); bottom stays hard, it sits on the screen edge
    r = 18; ramp = np.clip(np.arange(a.shape[1]) / r, 0, 1)
    a *= np.minimum(ramp, ramp[::-1])[None, :]
    a *= np.clip(np.arange(a.shape[0]) / r, 0, 1)[:, None]
    im.putalpha(Image.fromarray(a.astype(np.uint8)))
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    os.makedirs(os.path.dirname(OUT + name), exist_ok=True)
    im.save(OUT + name + '.png', optimize=True); print(name, im.size)
