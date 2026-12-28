"""Original SetTalk 16x24 sprites and 32x24 furniture atlas. Optional rebuild with Pillow."""
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]/'desktop/app/public'
def box(x,y,w,h,c):
 draw.rectangle((x+ox,y+oy,x+ox+w-1,y+oy+h-1),fill='#'+c)
ink='202439'
paper='fff6df'
wood='b17250'
img=Image.new('RGBA',(192,192))
draw=ImageDraw.Draw(img)
head=['.....#######....','...##hhhhhhh#...','..#hhhhhhhhhh#..','..#hllhhhlhhhh#.','.#hhhhhphhphhh#.','.#hhhppppppphh#.','.#hhppppppppph#.','..#pppeppppepp#.','..#pspeppppeps#.','...#ppppppppp#..','....##ppppp##...']
for i,hair in enumerate(['443442','975139','34385b','664456','cb8138','48415e','686077','794335']):
 for f in range(12):
  ox=f*16;oy=i*24
  skin=['ffca98','ffdbb4','d89874'][i%3]
  shirt=['4c869d','b56458','635694','3e776b'][i%4]
  y=3+(f in (1,3,5,7))
  if i%3==1:box(2,y+6,12,9,hair)
  if i%3==2:box(9,y-2,5,4,hair)
  for j,row in enumerate(head):
   for k,v in enumerate(row):
    if v!='.':box(k,j+y,1,1,{'#':ink,'h':hair,'l':'b78269','p':skin,'s':'e18c78','e':skin if j==7 and f==1 else ink}[v])
  if i%2:
   for x in [4,10]:
    box(x,y+7,4,1,ink);box(x,y+9,4,1,ink);box(x,y+8,1,1,ink)
   box(8,y+7,2,1,ink)
  box(3,y+11,10,7,ink);box(4,y+11,8,6,shirt)
  box(6,y+11,4,2,paper);box(8,y+12,1,4,ink);box(10,y+14,2,2,paper)
  for k in [0,1]:
   box(4+5*k,20,3,2,ink);box(3+6*k,22-(f==4+k*2),4,2,ink)
   box(2+10*k,y+15-(f==2+k),2,2,skin)
  if f==8:box(11,16,4,4,paper);box(11,16,4,1,wood)
  if f==9:box(8,y+9,2,1,'b45453')
  if f==10:box(8,14,7,8,paper);box(9,16,5,1,shirt);box(9,18,4,1,shirt)
  if f==11:box(1,0,2,4,'ffbc40');box(1,5,2,1,'ffbc40')
img.save(root/'staff.png',optimize=True)
img=Image.new('RGBA',(256,24));draw=ImageDraw.Draw(img);oy=0
for i in range(8):
 ox=i*32
 if i<2:
  for x in [2,27]:box(x,16,3,8,ink)
  box(0,14,32,3,wood);box(0,14,32,1,'ebc28c')
  for x in [1,17][:2-i]:
   box(x+6,10,3,4,ink);box(x,2,14,10,ink);box(x+1,3,12,8,'365576')
   for k in range(3):box(x+2,4+k*2,4+(k+i)%3*2,1,['66dfd2','dfa575','93acd2'][k])
 elif i==2:
  box(2,10,28,13,ink);box(3,9,26,10,'41777b');box(0,15,32,6,'59999a');box(3,16,26,2,'85bdb0');box(15,9,1,6,'285362')
 elif i==3:
  box(13,7,5,13,'6a4c42')
  for x,y in [(5,8),(12,2),(17,7),(10,10)]:box(x,y,9,6,'336258');box(x,y,7,3,'74a463')
  box(10,17,12,7,wood);box(9,17,14,2,paper)
 elif i==4:
  box(0,0,32,24,ink)
  for y in range(2,24,4):
   box(2,y,28,2,'45566a')
   for x in [4,7,24]:box(x,y,1,1,'72e2b6')
 elif i in [5,6]:
  box(0,1,32,21,ink);box(1,2,30,19,paper)
  for k in range(6):box(3+k%3*9,4+k//3*8,6,4+i%2*2,['eda362','93adae','ca6863','e6c76a'][k%4])
 else:
  box(0,0,32,24,'654337')
  for j in range(3):
   for k in range(7):box(2+k*4,2+j*8,3,5,['d58b55','5d8186',paper,'ac5450'][(j+k)%4])
img.save(root/'furniture.png',optimize=True)
