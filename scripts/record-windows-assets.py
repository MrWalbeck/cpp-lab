#!/usr/bin/env python3
"""Write the installer asset inventory from the exact Windows build input."""
import json
import re
import sys
from pathlib import Path
root=Path(__file__).resolve().parent.parent
app=Path(sys.argv[1]);dist=app/'web/assets'
valid=lambda n:re.fullmatch(r'[A-Za-z0-9_-]{1,100}\.(js|css|woff2?|wasm|png|svg|webp|jpg)',n)
known=json.loads((root/'desktop/installer/previous-assets.json').read_text())
assert all(valid(n) and isinstance(h,list) and all(re.fullmatch('[a-f0-9]{64}',x) for x in h) for n,h in known.items())
current=sorted(f.name for f in dist.iterdir() if f.is_file() and valid(f.name));assert current
(app/'managed-assets.json').write_text(json.dumps({'current':current,'previous':known},separators=(',',':'))+'\n')
