"""Create a private portable Electron x64 package from an existing Vite build."""
import argparse
import json
import re
import os
from hashlib import sha256
from pathlib import Path
import shutil
import subprocess
import sys
import urllib.request
import zipfile

version = '45.8.1'
hashes = {
    'win32': '79952d052efe63056a11e868b1261585222a2bad42591d92ee90e7c0e10d1178',
    'linux': 'd481723fa62485b11f9fb475f8d22b4d5646f39a500d4b4767f105c98140ed97',
}
root = Path(__file__).resolve().parent.parent
cache = root / '.desktop-cache'
parser = argparse.ArgumentParser()
parser.add_argument('platform', choices=hashes)
parser.add_argument('--download-only', action='store_true')
parser.add_argument('--zip', type=Path)
parser.add_argument('--native-preview', action='store_true', help='Include pinned x64 LLVM-MinGW and the opt-in native Windows editor runner')
parser.add_argument('--rust-console-preview', action='store_true', help='Build and include the private Rust console helper alongside the Windows native preview')
parser.add_argument('--rust-prefix', type=Path, help='Verified Rust 1.100.1 toolchain with the gnullvm target')
args = parser.parse_args()
if args.native_preview and args.platform != 'win32':
    parser.error('--native-preview requires win32')
if args.rust_console_preview and not (args.native_preview and args.rust_prefix):
    parser.error('--rust-console-preview requires --native-preview and --rust-prefix')
if args.rust_prefix and not args.rust_console_preview:
    parser.error('--rust-prefix requires --rust-console-preview')
name = f'electron-v{version}-{args.platform}-x64.zip'
cache.mkdir(exist_ok=True)
archive = cache / name

def digest(path):
    h = sha256()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

if not archive.exists() or digest(archive) != hashes[args.platform]:
    tmp = archive.with_suffix('.tmp')
    url = f'https://github.com/electron/electron/releases/download/v{version}/{name}'
    with urllib.request.urlopen(url, timeout=80) as response, tmp.open('wb') as output:
        shutil.copyfileobj(response, output, length=1024 * 1024)
    if digest(tmp) != hashes[args.platform]:
        tmp.unlink()
        raise SystemExit('Desktop runtime hash did not match the pinned SHA-256.')
    tmp.replace(archive)
if args.download_only:
    print(f'Verified: {archive}')
    raise SystemExit()
if not (root / 'dist/index.html').exists():
    raise SystemExit('Run npm run build first.')
out = cache / f'Cpp-Lab-{args.platform}-x64'
if out.exists():
    shutil.rmtree(out)
out.mkdir()
with zipfile.ZipFile(archive) as files:
    files.extractall(out)
    if args.platform == 'linux':
        for item in files.infolist():
            mode = (item.external_attr >> 16) & 0o777
            if mode:
                (out / item.filename).chmod(mode)
resources = out / 'resources'
(resources / 'default_app.asar').unlink(missing_ok=True)
app = resources / 'app'
app.mkdir()
for filename in ('main.cjs','preload.cjs','native-runner.cjs','update-runtime.cjs','windows-maintenance.cjs','package.json'):
    shutil.copy2(root / 'desktop' / filename, app / filename)
for filename in ('LICENSE','README.md'):
    shutil.copy2(root / filename, out / ('CPP-LAB-' + filename))
shutil.copytree(root / 'dist', app / 'web', dirs_exist_ok=True)
if args.platform == 'win32' and os.environ.get('VITE_CPP_LAB_ENABLE_UPDATES') == 'true':
    configured_repo = os.environ.get('VITE_CPP_LAB_GITHUB_REPO') or json.loads((root / 'release-target.json').read_text())['repository']
    configured_version = os.environ.get('VITE_CPP_LAB_VERSION') or ''
    key = os.environ.get('VITE_CPP_LAB_UPDATE_KEY') or ''
    if not re.fullmatch(r'[A-Za-z0-9-]{1,39}/[A-Za-z0-9_.-]{1,100}', configured_repo) or not re.fullmatch(r'(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})', configured_version) or not re.fullmatch(r'[A-Za-z0-9+/]{90,500}={0,2}', key):
        raise SystemExit('Invalid Windows release repo, version, or public update key.')
    (app / 'update-config.json').write_text(json.dumps({'repo': configured_repo, 'installedVersion': configured_version, 'publicKey': key}), encoding='utf-8')
if args.platform == 'win32':
    (out / 'electron.exe').replace(out / 'Cpp Lab.exe')
    brand = root / 'desktop/installer/icons'
    for ext in ('ico', 'png'):
        shutil.copy2(brand / ('icon.' + ext), app / ('cpp-lab.' + ext))
    subprocess.run([sys.executable, str(root / 'scripts/stamp-windows-icon.py'), str(out / 'Cpp Lab.exe'), str(brand / 'icon.ico')], check=True)
    subprocess.run([sys.executable, str(root / 'scripts/record-windows-assets.py'), str(app)], check=True)
if args.native_preview:
    kit = cache / 'toolchains'
    win_name = 'llvm-mingw-20261215-ucrt-x86_64'
    win_src = kit / 'llvm-win' / win_name
    host_name = 'llvm-mingw-20261215-ucrt-ubuntu-22.04-x86_64'
    archives = {
      win_name + '.zip': '3a8a99a53ba23f48e8f9c41214e3170a97aeb1b0b7d9dd2eb4e2c514669a2797',
      host_name + '.tar.xz': '7f4e94c4c3a22644d55d161c15c3c0cb4aae2373a83af87e460bb8c0af7058be',
    }
    for artifact, expected in archives.items():
        if not (kit / artifact).is_file() or digest(kit / artifact) != expected:
            raise SystemExit(f'Missing or unverified pinned toolchain archive: {artifact}')
    # Re-extract verified bytes for package provenance, never trust a mutable extracted cache.
    inputs = kit / 'package-inputs'
    if inputs.exists(): shutil.rmtree(inputs)
    inputs.mkdir()
    with zipfile.ZipFile(kit / (win_name + '.zip')) as files:
        files.extractall(inputs)
    subprocess.run(['tar','-xf',str(kit / (host_name + '.tar.xz')),'-C',str(inputs)],check=True)
    win_src = inputs / win_name
    native = resources / 'cpp-native'
    llvm = native / 'llvm'
    (llvm / 'bin').mkdir(parents=True)
    for filename in ('x86_64-w64-mingw32-clang++.exe','clang-23.exe','ld.lld.exe','libLLVM-23.dll','libclang-cpp.dll','libc++.dll','libunwind.dll','libwinpthread-1.dll','x86_64-w64-windows-gnu.cfg','mingw32-common.cfg'):
        shutil.copy2(win_src / 'bin' / filename, llvm / 'bin' / filename)
    for folder in ('include', 'x86_64-w64-mingw32', 'lib/clang/23'):
        shutil.copytree(win_src / folder, llvm / folder)
    shutil.copy2(win_src / 'LICENSE.TXT', llvm / 'LICENSE.TXT')
    subprocess.run([str(inputs / host_name / 'bin/x86_64-w64-mingw32-clang'), '-Wall','-Wextra','-Werror','-Os','-municode','-static', str(root / 'desktop/windows/job-runner.c'), '-o', str(native / 'job-runner.exe')], check=True)
    if args.rust_console_preview:
        rust_bin = args.rust_prefix.resolve() / 'bin'
        cargo = rust_bin / 'cargo'
        rustc = rust_bin / 'rustc'
        version_line = subprocess.check_output([str(rustc),'--version'],text=True).strip()
        if not version_line.startswith('rustc 1.100.1 '):
            raise SystemExit('The Windows Rust helper requires verified Rust 1.100.1.')
        target = 'x86_64-pc-windows-gnullvm'
        build_dir = cache / 'rust-console-preview'
        env = {**os.environ, 'RUSTC':str(rustc), 'CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER':str(inputs / host_name / 'bin/x86_64-w64-mingw32-clang')}
        subprocess.run([str(cargo), 'build', '--locked', '--offline', '--release', '--target', target, '--manifest-path', str(root / 'desktop/windows/rust-console/Cargo.toml'), '--target-dir', str(build_dir)], env=env, check=True)
        helper = build_dir / target / 'release/cpp-lab-console.exe'
        shutil.copy2(helper, native / helper.name)
        print(f'{digest(native / helper.name)}  {native / helper.name}')
    shutil.rmtree(inputs)
if args.zip:
    args.zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(args.zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=4) as package:
        for file in sorted(out.rglob('*')):
            if file.is_file():
                package.write(file, file.relative_to(out.parent))
    print(f'{digest(args.zip)}  {args.zip}')
print(f'Packaged: {out}')
