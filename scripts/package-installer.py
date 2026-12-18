#!/usr/bin/env python3
"""Build the offline, per-user Windows setup from the same payload as the ZIP."""
import argparse
import hashlib
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path)
parser.add_argument('--version', help='Require the installer to match this staged desktop app version')
args = parser.parse_args()
cache = root / '.desktop-cache'
app = cache / 'Cpp-Lab-win32-x64'
if not (app / 'Cpp Lab.exe').is_file():
    raise SystemExit('Run python3 scripts/package-desktop.py win32 first.')
version = json.loads((app / 'resources/app/package.json').read_text())['version']
if not re.fullmatch(r'[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}', version):
    raise SystemExit('Invalid staged desktop app version.')
if args.version is not None and args.version != version:
    parser.error(f'Staged app version {version} does not match --version {args.version}.')
workspace = cache / 'nsis-build'
workspace.mkdir(parents=True, exist_ok=True)
# Product artwork on the standard accessible Windows wizard controls.
paper, ink, accent, pale = '#241e1a', '#fff1df', '#ff9d68', '#f7efe6'
serif = ImageFont.truetype('LiberationSerif-Bold.ttf', 36)
mono = ImageFont.truetype('DejaVuSansMono.ttf', 10)
mono_tiny = ImageFont.truetype('DejaVuSansMono.ttf', 9)
side = Image.new('RGB', (164, 314), paper)
draw = ImageDraw.Draw(side)
brand = Image.open(root / 'desktop/installer/icons/icon.png').convert('RGBA').resize((44,44), Image.Resampling.LANCZOS)
side.paste(brand, (20, 30), brand)
draw.text((22, 102), 'Cpp Lab', font=serif, fill=ink)
draw.rectangle((23, 163, 61, 166), fill=accent)
draw.text((23, 180), 'OFFLINE C++', font=mono, fill='#e3cec0')
draw.text((23, 197), 'EDITOR & DIAGRAMS', font=mono_tiny, fill='#c6ae9f')
draw.text((23, 278), f'WINDOWS  /  {version}', font=mono_tiny, fill='#e3cec0')
side.save(workspace / 'sidebar.bmp')
header = Image.new('RGB', (150, 57), pale)
window_brand = Image.open(root / 'desktop/installer/icons/icon.png').convert('RGBA').resize((44,44),Image.Resampling.LANCZOS)
header.paste(window_brand,(100,6),window_brand)
draw = ImageDraw.Draw(header)
draw.text((11,23), 'CPP LAB',font=mono,fill='#664233')
draw.rectangle((11,38,36,40),fill='#b65027')
header.save(workspace / 'header.bmp')
shutil.copy2(root / 'desktop/installer/icons/icon.ico', workspace / 'cpp-lab.ico')
# The uninstaller removes only the exact payload. User-created files and app data are left alone.
entries = []
for file in sorted(app.rglob('*'), key=lambda f: (-len(f.parts), str(f))):
    rel = '\\'.join(file.relative_to(app).parts)
    if any(c in rel for c in '$"\r\n'):
        raise SystemExit(f'Unsupported payload name {file.name!r}')
    entries.append(f'{"RMDir" if file.is_dir() else "Delete"} "$INSTDIR\\cpp-lab-runtime\\{rel}"')
(workspace / 'uninstall.nsh').write_text('\n'.join(entries) + '\n', encoding='utf-8')
compiler = shutil.which('makensis')
env = os.environ.copy()
if not compiler:
    compiler = cache / 'nsis-bookworm/root/usr/bin/makensis'
    env['NSISDIR'] = str(cache / 'nsis-bookworm/root/usr/share/nsis')
if not Path(compiler).is_file():
    raise SystemExit('Install a current, compatible NSIS package (verified: Debian 3.08-3+deb12u1).')
args.output.resolve().parent.mkdir(parents=True, exist_ok=True)
subprocess.run([str(compiler), '-V3', f'-DAPP_VERSION={version}', f'-DSETUP_OUT={args.output.resolve()}', f'-DAPP_DIR={app}', f'-DASSETS={workspace}', f'-DUNINSTALL_FILES={workspace / "uninstall.nsh"}', str(root / 'desktop/installer/setup.nsi')], env=env, check=True)
digest = hashlib.sha256()
with args.output.open('rb') as fh:
    for block in iter(lambda: fh.read(1024 * 1024), b''):
        digest.update(block)
print(f'{digest.hexdigest()}  {args.output}')
