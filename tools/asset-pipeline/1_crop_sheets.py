from PIL import Image
I='/Users/yanai/Desktop/jlmgamejam/images/'
m=Image.open(I+'miriam-4expressions-strip.jpeg').convert('RGB')
L=Image.open(I+'lorenz panel.png').convert('RGB')
pad=7
M={'m1':(77,62,647,813),'m2':(0,935,1069,1691),'m3':(65,1738,839,2539),'m4':(45,2632,982,3574)}
for k,(a,b,c,d) in M.items(): m.crop((a+pad,b+pad,c-pad,d-pad)).save(f'crops/{k}.png')
LB={'l_full':(0,0,372,1024),'l_tm':(379,0,677,367),'l_tr':(684,0,1024,367),'l_mid':(379,383,957,645),'l_bot':(379,652,957,1024)}
for k,(a,b,c,d) in LB.items():
    p = 0 if k=='l_full' else pad
    L.crop((a+p,b+(p if b>0 else 0),c-(p if c<1024 else 0),d-(p if d<1024 else 0))).save(f'crops/{k}.png')
