# a tall picture as strips side by side: python3 -I strips.py <in.png> <out.png> <strips>
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); n=int(sys.argv[3]); w,h=im.size; s=-(-h//n); o=Image.new('RGB',(w*n+16*(n-1),s),(120,120,120))
for i in range(n): o.paste(im.crop((0,i*s,w,min(h,(i+1)*s))),(i*(w+16),0))
o.save(sys.argv[2]); print(o.size)
