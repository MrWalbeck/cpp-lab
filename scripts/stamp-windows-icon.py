#!/usr/bin/env python3
"""Replace the trusted Electron executable's existing Windows icon resources."""
import hashlib
from pathlib import Path
import struct
import sys
import lief

exe,ico=map(Path,sys.argv[1:]);src=ico.read_bytes()
assert src[:4]==b'\x00\x00\x01\x00'
images={}
for i in range(struct.unpack_from('<H',src,4)[0]):
 start=6+i*16;w,h,colors,reserved,planes,bits,length,offset=struct.unpack_from('<BBBBHHII',src,start)
 assert length>0 and offset+length<=len(src)
 images[(w,h)]=(src[offset:offset+length],colors,reserved,planes,bits)

def resources(binary):
 def leaves(node):
  for child in node.childs:
   for leaf in child.childs:
    if not leaf.is_data:raise ValueError('Unexpected PE resource nesting')
    yield child.id,leaf
 icons,groups=[next(x for x in binary.resources.childs if x.id==k) for k in (3,14)]
 return {i:[n for k,n in leaves(icons) if k==i] for i in {n.id for n in icons.childs}},[l for _,l in leaves(groups)]

def digest_sections(binary):
 return {p.name:hashlib.sha256(p.content).digest() for p in binary.sections if not p.name.startswith('.rsrc')}

binary=lief.PE.parse(exe);assert binary and not binary.has_signatures and binary.has_resources
original=digest_sections(binary);icons,groups=resources(binary);used=set()
assert groups
for group in groups:
 data=bytes(group.content);magic,kind,count=struct.unpack_from('<HHH',data);assert magic==0 and kind==1 and len(data)==6+14*count
 changed=[]
 for i in range(count):
  w,h,_,_,_,_,_,idx=struct.unpack_from('<BBBBHHIH',data,6+14*i)
  image,colors,reserved,planes,bits=images[(w,h)]
  assert idx in icons
  for entry in icons[idx]:entry.content=image
  used.add(w or 256);changed.append(struct.pack('<BBBBHHIH',w,h,colors,reserved,planes,bits,len(image),idx))
 group.content=data[:6]+b''.join(changed)
assert {16,32,48,256}.issubset(used)
config=lief.PE.Builder.config_t();config.resources=True
result=exe.with_suffix('.branded.exe')
try:
 binary.write(result,config);verified=lief.PE.parse(result);assert verified is not None
 assert digest_sections(verified)==original,'An executable code section changed while applying the icon.'
 rendered=list(verified.resources_manager.icons)
 assert len(rendered)==len(used) and all(bytes(icon.pixels)==images[(icon.width,icon.height)][0] for icon in rendered)
 result.replace(exe);print('Verified Cpp Lab icon resources at sizes:',', '.join(map(str,sorted(used))))
finally:
 result.unlink(missing_ok=True)
