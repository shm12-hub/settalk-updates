"""Build original high-density SetTalk pixel atlases. Run with Python + Pillow."""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[1]/'desktop/app/public'
R=Random(651)
def sheet(w,h):
    global img,draw
    img=Image.new('RGBA',(w,h))
    draw=ImageDraw.Draw(img)
    origin(0,0)
def origin(x,y):
    global X,Y
    X,Y=x,y
def col(c):
    return '#'+c if isinstance(c,str) else c
def rect(x,y,w,h,c):
    draw.rectangle((X+x,Y+y,X+x+w-1,Y+y+h-1),fill=col(c))
def oval(x,y,w,h,c):
    draw.ellipse((X+x,Y+y,X+x+w-1,Y+y+h-1),fill=col(c))
def line(x,y,a,b,c,w=1):
    draw.line((X+x,Y+y,X+a,Y+b),fill=col(c),width=w)
def ramp(x,y,w,h,a,b):
    a,b=bytes.fromhex(a),bytes.fromhex(b)
    for i in range(h):
        rect(x,y+i,w,1,tuple(u+(v-u)*i//(h-1) for u,v in zip(a,b)))
def save(name):
    img.save(ROOT/(name+'.png'),optimize=True)

ink='1b2337'
ivory='fff5d7'
gold='e9ae6c'
teal='64d8cf'
# Three skyline strips. The sky behind the skyline follows the live KST gradient.
sheet(640,360*3)
for phase,(far,near,water,deep,glint,lit) in enumerate([
 ('90b9d1','567c98','82bfd6','417d9f','ccf3fa','e6f7f4'),
 ('b58299','634f79','db8e79','4c4f79','ffcb83','ffd687'),
 ('394975','192947','304477','101d38','44789b','ffd58a')]):
    origin(0,phase*360)
    if phase==2:
        for _ in range(130):
            rect(R.randrange(640),R.randrange(120),1,1,'c5edff')
    oval(556,42,23,23,'fff2bd')
    if phase==2: oval(561,40,21,21,'00000000')
    for _ in range(15):
        x=R.randrange(620);y=R.randrange(19,120)
        for k in range(4):
            rect(x+R.randrange(19),y+k*2,12+R.randrange(46),2,'ffd5b537' if phase else 'ffffff7c')
    for layer,wall in enumerate([far,near]):
        r=Random(980+layer)
        x=-6
        while x<640:
            w=r.randrange(14,37);y=r.randrange(94,203)+layer*34
            rect(x+3,y-5,w-6,6,wall)
            if r.random()<.4:
                rect(x+5,y-15,1,12,wall);rect(x+5,y-16,1,1,'ff7e69')
            rect(x,y,w,270-y,wall);rect(x,y,4,270-y,'1d2b4c70')
            rect(x+4,y,w-4,1,'f2edd857')
            for j in range(y+4,266,5):
                for i in range(x+6,x+w-2,4):
                    v=r.random()
                    rect(i,j,2,2,lit if v<(.12,.31,.41)[phase] else '13273e69')
            x+=w+r.randrange(1,5)
    ramp(0,270,640,80,water,deep)
    for x in range(0,640,29):
        for i in range(27):
            rect(x+R.randrange(-6,7),270+i*2,1+R.randrange(6),1,lit if i<13 else glint)
    for _ in range(730):
        rect(R.randrange(640),R.randrange(270,345),R.randrange(2,12),1,glint)
    for x in range(16,640,79):
        rect(x,218,3,58,ink)
        for dx in range(-37,40,10):line(x+1,219,x+dx,255,glint)
        rect(x,218,3,2,lit)
    rect(0,255,640,6,ink);rect(0,255,640,1,lit)
    for x in range(6,640,13):rect(x,258,3,1,ivory)
    ramp(0,344,640,16,'53617a',ink)
    for x in range(0,640,22):line(x,345,x-9,359,ink)
save('river')
# Seven interchangeable beams, window bays, wood, ceiling lights and machine room.
sheet(1280,720)
rect(188,122,904,575,ink)
rect(190,124,900,4,gold)
rect(189,690,902,5,'475065')
rect(194,49,104,75,ink);rect(189,46,114,5,gold)
rect(196,52,101,5,'5b6875')
ramp(209,57,74,624,'52798c','192c42')
for x in [194,203,281,290,1076,1085]:
    sy=56 if x<300 else 128
    rect(x,sy,4,688-sy,'4a5160');rect(x,sy,1,688-sy,'f4c68c')
for y in range(65,680,18):
    line(211,y+5,279,y,'83adbf48')
for floor in range(1,8):
    y=674-(floor-1)*78
    origin(298,y-68)
    wall=['','695146','4f606a','875456','70534c','33445e','86644c','564036'][floor]
    rect(0,0,776,68,wall)
    for x in range(10,770,64):
        rect(x,3,57,48,ink)
        rect(x+2,5,53,44,'00000000')
        rect(x+2,5,3,44,'fff6d632')
        rect(x+28,5,2,44,ink);rect(x+2,17,53,1,ink)
        rect(x-1,50,59,2,gold)
    for x in [0,189,381,573,767]:
        rect(x,0,9,54,ink);rect(x+1,0,4,54,'885e45');rect(x+6,0,1,54,gold)
    ramp(0,53,776,15,'6b4338','ba7952')
    for i in range(3):
        rect(0,53+i*5,776,1,'553f3a')
        for x in range(15+i*8,774,40):rect(x,54+5*i,1,4,'6b463d')
    rect(0,68,776,2,'fabd7a');rect(0,71,776,3,'454654')
    for x in range(31,760,96):
        rect(x-3,0,51,4,ink);rect(x,3,45,2,'fff6c2')
        for i in range(13):
            rect(x-i,5+2*i,45+2*i,2,(255,221,154,65-i*5))
    origin(0,0)
    rect(210,y,71,3,ink)
# Flush crown lettering in the upper fascia.
rect(301,105,771,20,ink);rect(301,105,771,2,'af805d')
glyphs={'S':[31,16,16,31,1,1,31],'E':[31,16,16,30,16,16,31],'T':[31,4,4,4,4,4,4],'A':[14,17,17,31,17,17,17],'L':[16,16,16,16,16,16,31],'K':[17,18,20,24,20,18,17]}
for i,c in enumerate('SETTALK'):
    for j,row in enumerate(glyphs[c]):
        for k in range(5):
            if row&(16>>k):rect(632+i*16+2*k,109+2*j,2,2,'fffef2')
for x in range(309,1064,36):rect(x,91,2,14,'bcd2db')
rect(309,90,757,2,'e4eff0')
for x in [510,542,802,834]:rect(x,47,5,58,ink);rect(x,48,1,57,gold)
for x in range(504,846,12):rect(x,40,7,11,'825039')
rect(496,47,360,6,ink);rect(496,51,360,2,gold)
for x in range(530,832,52):line(x,53,x,62,ink);oval(x-3,61,7,5,'fff7bf')
# Shaft plates, centered 16 logical pixels above each floor.
origin(0,0)
digits=['','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001010010010']
for floor in range(1,8):
    y=2*(337-(floor-1)*39-16)
    rect(178,y-14,34,28,'132637')
    for i,bits in enumerate((digits[floor],'111100110100100')):
        for j,bit in enumerate(bits):
            if bit=='1':rect(180+i*16+j%3*4,y-10+j//3*4,4,4,'fce6bb')
save('tower')
# Leaf clusters, branching trunks and snow caps.
sheet(88*4,102)
for i,palette in enumerate([['8b4763','c75e85','f498ac','ffe2da'],['1a4141','286452','56a070','acd283'],['7e3033','bc4a2e','ed8136','ffd568'],['203855','48647d','8ba6bc','effaff']]):
    origin(88*i,0)
    rect(41,44,6,58,'513747');rect(44,45,2,55,'936b50')
    for j in range(9):
        x=R.randrange(14,75);y=R.randrange(17,52)
        line(44,88-j*3,x,y,'553744',3)
    for cx,cy in [(23,54),(61,53),(42,42),(26,31),(58,30),(43,18)]:
        for j in range(22):
            x=cx+R.randrange(-9,9);y=cy-j+9
            oval(x-11,y,22,13,palette[j//6])
            for k in range(5):rect(x+R.randrange(-9,9),y+R.randrange(2,10),3,2,R.choice(palette[1:]))
    rect(28,94,32,8,ink);rect(27,94,34,2,gold)
save('garden')
# Furniture, 64 × 48 tiles. Each module has its own silhouette and grounding shadow.
sheet(64*12,48)
for n in range(12):
    origin(n*64,0)
    oval(1,42,62,6,'14162965')
    if n in (0,1,8,9):
        for x in (4,56):rect(x,31,4,16,ink)
        rect(1,29,62,4,'814831');rect(0,28,64,2,'f5bc84')
        if n==8:
            ramp(2,31,60,15,'77493b','513442')
            rect(4,33,56,1,gold);rect(4,43,56,1,gold)
            rect(12,11,24,17,'372f3b');rect(14,13,20,5,'e7c2a1')
            for x in (16,27,46,54):rect(x,22,6,6,ivory);rect(x,21,6,2,'673932')
        elif n==9:
            rect(5,32,54,4,'64393b');rect(27,20,11,8,ink)
            rect(22,14,21,7,'547b7f');rect(23,14,19,2,ivory)
        else:
            for x in ([2,33] if n==0 else [3]):
                w=29 if n==0 else 40
                rect(x+w//2,17,3,11,ink);rect(x,5,w,20,ink)
                ramp(x+2,7,w-4,16,'182541','375582')
                for j in range(5):
                    rect(x+4,8+j*3,2,1,gold);rect(x+8,8+j*3,R.randrange(5,16),1,[teal,'e89994','a8b6ff'][j%3])
            if n==1:rect(49,20,8,8,ivory);rect(49,20,8,2,'906045')
    elif n==2:
        rect(6,36,52,10,ink)
        for x in (5,32):
            rect(x,15,27,23,ink);ramp(x+1,16,25,17,'629b8c','255667')
            rect(x,31,27,8,'397577');rect(x,31,26,2,'85c2a7')
        for x in (1,55):rect(x,27,8,15,'2e515c');rect(x,27,8,3,'68a99a')
        rect(11,22,10,9,'f5bc78');rect(42,21,10,10,'fbdba5')
    elif n==3:
        for i in range(24):
            x,y=R.randrange(15,48),R.randrange(7,30)
            line(32,38,x,y,'204139')
            oval(x-5,y-6,10,10,R.choice(['2b5850','679655','a9ba5f']))
        ramp(22,32,21,14,'e3ac79','9a4f42');rect(20,31,25,3,ivory)
    elif n==4:
        for x in (2,32):
            rect(x,2,29,44,ink)
            for y in range(5,46,6):
                rect(x+2,y,25,4,'425574');rect(x+4,y+1,12,2,'172337')
                for k in (19,23):rect(x+k,y+1,2,2,R.choice([gold,teal]))
    elif n in (5,6):
        rect(1,1,62,38,ink);rect(3,3,58,34,ivory)
        for x in (10,48):rect(x,39,3,8,ink)
        for j in range(8):
            x=6+(j%4)*14;y=6+(j//4)*15
            rect(x,y,10,11,['dd9056','96abae','cf6b64','deb55f'][j%4])
            if n==5:rect(x+2,y+3,5,1,'845456');rect(x+2,y+6,4,1,'845456')
            else:oval(x+1,y+2,7,7,ivory)
    elif n==7:
        rect(2,1,60,45,'53303a')
        for j in range(3):
            rect(2,14+j*15,60,2,gold)
            for k in range(11):
                h=R.randrange(7,13);x=5+5*k;y=14+j*15-h
                rect(x,y,4,h,R.choice(['ba6552','558482',ivory,'956545']))
                rect(x,y+2,4,1,gold)
    elif n==10:
        for x in (0,32):
            rect(x,0,32,48,ink);ramp(x+2,2,28,45,'42637b','b1cede')
            for k in range(4):line(x+16+k,4,x+3+k,26,'eaf9ff70')
            rect(x+24,20,2,12,gold)
    else:
        for x in (4,24,44):
            rect(x,19,11,26,ink);rect(x+1,22,9,21,'7894a8');rect(x,18,11,3,teal)
save('furniture')
# 8 hairstyles × 12 poses. Bodies are drawn at native 32 × 48, no enlarged source bitmap.
sheet(384,384)
for i,(hair,shine,coat) in enumerate([
 ('332738','745464','366589'),('733f30','b6754d','85445a'),('25283b','475577','376e70'),('503654','936777','605392'),
 ('944d2d','df9555','466b5a'),('312842','735786','a4573f'),('555568','a9aabe','3b4c69'),('432936','8c4c43','8b6439')]):
    skin=['ffd6ad','f0af87','ffdfbf'][i%3]
    for f in range(12):
        origin(f*32,i*48)
        lift=1 if f in (1,3,5,7) else 0
        y=4+lift
        for j in range(2):
            x=9+j*8+([-3,0,3,0][f-4]*(1-2*j) if 4<=f<=7 else 0)
            rect(x,38,6,7,ink);rect(x-1,44-(f==4+2*j)*2,8,3,ink)
        oval(5,21,22,20,ink);rect(7,31,18,10,ink);rect(8,28,16,11,coat)
        rect(12,26,8,6,ivory);rect(15,29,2,9,'293453');rect(19,34,4,4,ivory);rect(19,34,4,1,teal)
        for j in range(2):
            x=4+j*19;b=34-(f==2+j)*3
            oval(x,b-5,5,8,coat);oval(x,b,5,5,skin)
        if i in (1,3,7):oval(2,y+4,28,25,hair)
        if i in (2,7):oval(16,0,11,10,ink);oval(17,1,9,8,hair)
        oval(2,y,28,24,ink);oval(3,y+1,26,22,hair)
        oval(5,y+6,22,18,'c97b62');oval(5,y+5,22,18,skin)
        for x in (3,25):oval(x,y+13,4,6,skin)
        for j in range(4):
            x=4+j*5
            oval(x,y+2+(i+j)%3,10,7+(i+j)%4,hair)
            line(x+1,y+5,x+5,y+3,shine,2)
        for j in range(2):
            x=9+j*11
            rect(x,y+12,4,1,hair)
            if f==1:rect(x,y+16,4,1,ink)
            else:rect(x,y+14,3,4,ink);rect(x,y+14,1,1,'ffffff')
            rect(x-2+j*3,y+18,4,2,'f29487')
            if i%3==0:
                rect(x-2,y+13,8,1,ink);rect(x-2,y+18,8,1,ink)
                for b in (x-2,x+5):rect(b,y+13,1,5,ink)
                rect(15,y+14,3,1,ink)
        rect(15,y+20,3,1+(f==9),'984f4c')
        if f==8:
            oval(23,32,8,7,ivory);rect(19,31,9,9,ivory);rect(19,31,9,2,'78422f')
        if f==10:
            rect(16,28,13,14,gold);rect(17,29,11,12,ivory)
            for b in (31,34,37):rect(18,b,8,1,'628aa1')
        if f==11:rect(1,0,3,7,'ffb640');rect(1,9,3,3,'ffb640')
save('staff')
