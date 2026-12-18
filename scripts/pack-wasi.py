"""Build the fixed WASI sysroot used by the local Clang worker. Python 3.9+."""
from hashlib import sha256
from pathlib import Path, PurePosixPath
import json
import tarfile
from urllib.request import urlopen
import sys

url = 'https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-33/wasi-sysroot-33.0%2Bm.tar.gz'
checksum = '063bc1b56582b9923e08ac9b89e58789618d851763f01530b3ff20b9e5df0ca3'
old, output, archive = map(Path, sys.argv[1:4])
if not archive.exists() or sha256(archive.read_bytes()).hexdigest() != checksum:
    with urlopen(url, timeout=60) as response:
        downloaded = response.read(130_000_000)
    if sha256(downloaded).hexdigest() != checksum:
        raise RuntimeError('WASI SDK integrity check failed')
    archive.parent.mkdir(parents=True, exist_ok=True)
    archive.write_bytes(downloaded)

entries = {}
with tarfile.open(old) as base:
    for item in base:
        if item.isfile():
            entries[item.name] = base.extractfile(item).read()
with tarfile.open(archive) as sdk:
    for item in sdk:
        if not item.isfile():
            continue
        path = '/'.join(PurePosixPath(item.name).parts[1:])
        parts = PurePosixPath(path).parts
        if not parts or '..' in parts:
            continue
        if path.startswith('include/wasm32-wasip1/'):
            if len(parts) > 3 and parts[2] == 'noeh':
                continue
        elif not (path.startswith('lib/wasm32-wasip1/') and (len(parts) == 3 and path.endswith(('.a', '.o')) or len(parts) == 4 and parts[2] == 'eh' and path.endswith('.a'))):
            continue
        entries[path] = sdk.extractfile(item).read()

# Preserve all SDK paths and bytes while avoiding a second stored copy of almost
# every libc++ header. The generated loader rebuilds these read-only views.
canonical = {}
aliases = {}
for name in sorted(entries, key=lambda x: (x.startswith('include/wasm32-wasip1/eh/'), x)):
    if not name.startswith(('include/c++/v1/', 'include/wasm32-wasip1/eh/c++/v1/')):
        continue
    data = entries[name]
    key = sha256(data).digest()
    other = canonical.get(key)
    if other is not None and name.startswith('include/wasm32-wasip1/eh/') and data == entries[other]:
        aliases[name] = other
    else:
        canonical.setdefault(key, name)
for name in aliases:
    del entries[name]
entries['.cpplab-header-aliases.json'] = json.dumps(aliases, separators=(',', ':')).encode()

directories = {str(parent) for path in [*entries, *aliases] for parent in PurePosixPath(path).parents if str(parent) != '.'}
with output.with_suffix('.tmp').open('wb') as out:
    for name in sorted(directories | entries.keys()):
        if len(name.encode()) > 100:
            raise RuntimeError('The compiler archive reader supports only short ustar paths')
        info = tarfile.TarInfo(name)
        info.type = tarfile.DIRTYPE if name in directories else tarfile.REGTYPE
        data = entries.get(name, b'')
        info.size = len(data)
        info.mode = 0o755 if name in directories else 0o644
        header = bytearray(info.tobuf(format=tarfile.USTAR_FORMAT))
        # The YoWASP reader expects directory names without a trailing slash.
        header[:100] = name.encode().ljust(100, b'\0')
        header[148:156] = b'        '
        header[148:156] = f'{sum(header):06o}\0 '.encode()
        out.write(header)
        out.write(data)
        out.write(b'\0' * (-len(data) % 512))
    out.write(b'\0' * 1024)
output.with_suffix('.tmp').replace(output)
