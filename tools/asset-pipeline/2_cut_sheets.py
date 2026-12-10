import os, glob
from PIL import Image
from rembg import remove, new_session
s = new_session('isnet-anime', providers=['CPUExecutionProvider'])
for f in sorted(glob.glob('crops/*.png')):
    out = remove(Image.open(f), session=s, post_process_mask=True)
    out.save('cut/' + os.path.basename(f)); print('cut', f)
