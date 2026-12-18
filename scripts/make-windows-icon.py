#!/usr/bin/env python3
"""Render the Cpp Lab mark for light and dark Windows taskbars."""
from pathlib import Path
from PIL import Image, ImageDraw
import sys
root=Path(__file__).resolve().parent.parent
out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'desktop/installer/icons'
out.mkdir(parents=True,exist_ok=True)
# Same double-plus braces as src/assets/logo-mark.svg. Thicker strokes survive shell scaling.
S=1024
im=Image.new('RGBA',(S,S));d=ImageDraw.Draw(im)
d.rounded_rectangle((45,45,S-46,S-46),radius=205,fill='#2b211c',outline='#906146',width=24)
color='#ff9a61';stroke=26
scale=2.14
point=lambda x,y: (round(S/2+(x-256)*scale),round(S/2+(y-256)*scale))
def draw(seq):
 current=None;points=[]
 for item in seq:
  if len(item)==2:current=item;points.append(point(*item));continue
  x,y=current;cx,cy,nx,ny=item
  for i in range(1,25):
   t=i/24;u=1-t;points.append(point(u*u*x+2*u*t*cx+t*t*nx,u*u*y+2*u*t*cy+t*t*ny))
  current=(nx,ny)
 w=round(stroke*scale);d.line(points,fill=color,width=w,joint='curve')
 for x,y in (points[0],points[-1]):d.ellipse((x-w/2,y-w/2,x+w/2,y+w/2),fill=color)
left=[(196,120),(150,120,150,168),(150,216),(150,256,108,256),(150,256,150,296),(150,344),(150,392,196,392)]
draw(left);draw([tuple(512-v if j%2==0 else v for j,v in enumerate(row)) for row in left]);
for x in (221,291):draw([(x,233),(x,279)]);draw([(x-23,256),(x+23,256)])
icon=im.resize((256,256),Image.Resampling.LANCZOS);icon.save(out/'icon.png',optimize=True);icon.save(out/'icon.ico',sizes=[(16,16),(24,24),(32,32),(40,40),(48,48),(64,64),(128,128),(256,256)])
