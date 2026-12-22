import struct,subprocess,hashlib,zipfile,io,xml.etree.ElementTree as ET
from pathlib import Path
def read(b):
 u=lambda i:struct.unpack_from('<I',b,i)[0]
 h=lambda i:struct.unpack_from('<H',b,i)[0]
 p=u(60);assert b[:2]==b'MZ' and b[p:p+4]==b'PE\0\0' and h(p+4)==0x8664
 opt=p+24;assert h(opt)==0x20b
 sec=opt+h(p+20)
 for i in range(h(p+6)):
  off=sec+i*40
  if b[off:off+8].rstrip(b'\0')==b'.rsrc':
   va=u(off+12);raw=u(off+20);size=u(off+8)
   assert va==u(opt+128) and size==u(opt+132) and va+size<=u(opt+56)
   return va,raw,size,opt+64
 raise ValueError('missing resources')
def link(args,out):
 # First pass resolves the real resource base for each executable.
 args=['ld','-mi386pep','-e','start','--subsystem','windows:6.0','--image-base','0x400000','--enable-reloc-section','-s','-o',out]+args
 subprocess.run(args,check=True)
 va,raw,size,_=read(Path(out).read_bytes())
 r=bytearray(Path('resource.bin').read_bytes());assert len(r)==size
 for i in [0xb8,0xc8,0xd8]:
  pos=struct.unpack_from('<I',r,i)[0]-0x57000
  assert 0<=pos<size
  struct.pack_into('<I',r,i,va+pos)
 Path('correct.bin').write_bytes(r)
 subprocess.run(['objcopy','-I','binary','-O','elf64-x86-64','-B','i386:x86-64','--rename-section','.data=.rsrc,alloc,load,readonly,data,contents','correct.bin','correct.o'],check=True)
 args[args.index('resource.o')]='correct.o'
 subprocess.run(args,check=True)
 check(Path(out).read_bytes())
def check(b):
 va,raw,size,cs=read(b)
 def walk(at,types):
  n,m=struct.unpack_from('<HH',b,raw+at+12)
  for i in range(n+m):
   ident,addr=struct.unpack_from('<II',b,raw+at+16+i*8)
   if addr>>31:yield from walk(addr&0x7fffffff,types+[ident])
   else:
    pos,length=struct.unpack_from('<II',b,raw+addr)
    assert pos>=va and pos+length<=va+size
    yield types[0],b[raw+pos-va:raw+pos-va+length]
 items=dict(walk(0,[]))
 assert set(items)=={3,14,24} and items[3].startswith(b'\x89PNG')
 assert ET.fromstring(items[24]).find('.//{*}requestedExecutionLevel').get('level')=='asInvoker'
 assert struct.unpack_from('<I',items[14],14)[0]==len(items[3])
 print('OK PE resources',hex(va),[len(i) for i in items.values()])
def checksum(p):
 b=bytearray(p.read_bytes());cs=read(b)[-1];b[cs:cs+4]=bytes(4)
 words=memoryview(b)[:len(b)//2*2].cast('H');v=sum(words)+(b[-1] if len(b)%2 else 0)
 while v>>16:v=(v&65535)+(v>>16)
 struct.pack_into('<I',b,cs,v+len(b));p.write_bytes(b)
