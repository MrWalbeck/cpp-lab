#!/usr/bin/env python3
"""Collect package-provided licenses for JavaScript shipped in the app."""
import json
from pathlib import Path
import subprocess

root=Path(__file__).resolve().parent.parent
packages=subprocess.check_output(['npm','ls','--omit=dev','--all','--parseable'],cwd=root,text=True).splitlines()
notices={}
for location in packages:
    folder=Path(location)
    if folder==root:
        continue
    manifest=json.loads((folder/'package.json').read_text())
    key=(manifest['name'],manifest['version'])
    if key in notices:
        continue
    files=sorted(p for p in folder.iterdir() if p.is_file() and p.name.lower().startswith(('license','notice','copying')))
    if not files and key[0] != '@yowasp/clang':
        raise SystemExit(f'Missing packaged license for {key[0]} {key[1]}')
    if files:
        notices[key]='\n\n'.join(f'{p.name}\n\n{p.read_text(encoding="utf-8",errors="replace").strip()}' for p in files)
(root/'public/licenses/npm-notices.txt').write_text('\n\n'.join(f'===== {name} {version} =====\n\n{text}' for (name,version),text in sorted(notices.items()))+'\n',encoding='utf8')
