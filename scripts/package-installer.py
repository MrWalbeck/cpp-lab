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
# Draw the wizard art from the app palette rather than copying another app's assets.
paper, ink, accent, pale = '#25221f', '#faf7f2', '#ee9566', '#f4eae0'
product = ImageFont.truetype('DejaVuSans-Bold.ttf', 21)
mono = ImageFont.truetype('DejaVuSansMono.ttf', 12)
hero = ImageFont.truetype('DejaVuSansMono-Bold.ttf', 23)
side = Image.new('RGB', (164, 314), paper)
draw = ImageDraw.Draw(side)
draw.rectangle((20, 24, 22, 67), fill=accent)
draw.text((32, 24), 'Cpp Lab', font=product, fill=ink)
draw.text((33, 52), 'WINDOWS SETUP', font=mono, fill=accent)
draw.text((21, 237), '{ C++ }', font=hero, fill=accent)
draw.text((22, 281), f'{version} PREVIEW', font=mono, fill='#d8c9bc')
side.save(workspace / 'sidebar.bmp')
header = Image.new('RGB', (150, 57), pale)
draw = ImageDraw.Draw(header)
draw.text((14, 14), '{ C++ }', font=hero, fill='#743c22')
header.save(workspace / 'header.bmp')
icon = Image.new('RGBA', (256, 256))
draw = ImageDraw.Draw(icon)
draw.rounded_rectangle((4, 4, 251, 251), 52, fill=paper)
draw.text((128, 128), 'C++', font=ImageFont.truetype('DejaVuSansMono-Bold.ttf', 92), anchor='mm', fill=accent)
icon.save(workspace / 'cpp-lab.ico', sizes=[(16, 16),(32, 32),(48, 48),(128, 128),(256, 256)])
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
