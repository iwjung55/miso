"""Make a private, verified source and review checkpoint. Run from the project root."""
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
WEB = Path('ios/Daymark/Web/index.html')
KIT = Path('store-kit')
SCREENS = ('01-today', '02-drinks', '03-science', '04-tea', '05-sleep', '06-replay')
# Limit discovery to source trees and their actual languages. Never collect
# runtime stores, local environment files, signing profiles or test output.
TREES = {
    'src': {'.tsx', '.ts', '.css'},
    'e2e': {'.ts'},
    'server': {'.mjs'},
    'scripts': {'.py', '.mjs', '.swift'},
    'docs': {'.md'},
    'ios/Daymark': {'.swift'},
    'ios/Tests': {'.swift'},
}
SOURCES = '''
.gitignore README.md DESIGN.md PRODUCT.md package.json package-lock.json
index.html tsconfig.json vite.config.ts playwright.config.ts
src/release/notices.json src/art/paper.svg sw/sw.template.js
store/metadata.json store/review.css store/site.css
public/font-licenses.txt public/icon.svg public/manifest.webmanifest
public/shore.webp public/moonrise.webp public/icons/icon-192.png
public/icons/icon-512.png public/icons/apple-touch-icon.png public/icons/icon-full.svg
ios/.gitignore ios/test.sh ios/Daymark/Notices.txt ios/Daymark/Daymark.entitlements
ios/Daymark/Info.plist ios/Daymark/PrivacyInfo.xcprivacy
ios/Daymark/Assets.xcassets/Contents.json
ios/Daymark/Assets.xcassets/AppIcon.appiconset/Demi.png
ios/Daymark/Assets.xcassets/AppIcon.appiconset/Contents.json
ios/Daymark/Assets.xcassets/LaunchBackground.colorset/Contents.json
ios/Daymark.xcodeproj/project.pbxproj
ios/Daymark.xcodeproj/xcshareddata/xcschemes/Demi.xcscheme
'''.split()
MATERIALS = '''
App-Store-review.md Captures.json Demi-icon.png Device-testing.md
Listing.txt Readiness.txt Start-here.html Verification.md metadata.json review.css
site/consumer-health/index.html site/index.html site/terms/index.html site/privacy/index.html
site/dm-sans.woff2 site/newsreader.woff2 site/font-licenses.txt site/icon.svg
site/shore.webp site/site.css
'''.split()


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def files():
    source = {Path(name) for name in SOURCES} | {WEB}
    for folder, allowed in TREES.items():
        for path in Path(folder).rglob('*'):
            if any(part.startswith('.') or part in ('node_modules', 'DerivedData', 'build', 'xcuserdata')
                   for part in path.parts):
                continue
            if path.suffix in allowed and path.is_file():
                source.add(path)
    source.update(Path('src/art/press').glob('*.webp'))
    materials = {KIT / name for name in MATERIALS}
    for name in SCREENS:
        for folder in ('thumbnails', 'screenshot-drafts'):
            materials.add(KIT / folder / (name + '.png'))
    for path in source | materials:
        require(path.is_file() and path.resolve() == ROOT / path, f'Missing file or symlink at {path}')
    return source, materials


def check_current():
    manifest = json.loads((KIT / 'Captures.json').read_bytes())
    source_hash = subprocess.check_output(['node', '--input-type=module', '-e',
        """import {inputsDigest} from './scripts/bundle-inputs.mjs';
           import {contact} from './scripts/contact.mjs';
           console.log(inputsDigest(contact))"""], text=True).strip()
    require(f'name="demi-inputs" content="{source_hash}"' in WEB.read_text(), 'Run npm run ios:prepare.')
    require(manifest.get('documentHash') == digest(WEB), 'Capture the current bundle with ios:smoke -- --capture.')
    for key, folder in [('drafts', 'screenshot-drafts'), ('thumbnails', 'thumbnails')]:
        recorded = manifest.get(key)
        for name in SCREENS:
            path = KIT / folder / (name + '.png')
            require(isinstance(recorded, dict) and recorded.get(name) == digest(path),
                    f'Capture missing or changed for {path}. Run npm run ios:smoke -- --capture.')
    require(subprocess.run(['node', 'scripts/store.mjs', '--check']).returncode == 0,
            'Generated review files are missing or out of date.')
    # Open release items are allowed in a private snapshot. A stale report is not.
    report = subprocess.run(['node', 'scripts/review.mjs'], stdout=subprocess.PIPE)
    require(report.returncode in (0, 1) and b'OK ' in report.stdout
            and report.stdout == (KIT / 'Readiness.txt').read_bytes(),
            'Refresh the private report with node scripts/review.mjs > store-kit/Readiness.txt.')


def pack(target, paths, root, title):
    names = {str(Path(title) / p.relative_to(root)): p for p in sorted(paths)}
    with ZipFile(target, 'x', ZIP_DEFLATED, compresslevel=6) as z:
        for name, path in names.items():
            z.write(path, name)
    with ZipFile(target, 'r') as z:
        require(z.namelist() == list(names) and z.testzip() is None, 'Archive validation failed.')
        for name, path in names.items():
            require(z.read(name) == path.read_bytes(), f'File changed while archiving {path}.')
    print(f'Checked {len(names)} files in {target.name}.')


def main():
    require(Path.cwd().resolve() == ROOT, 'Run from the project root.')
    require(len(sys.argv) == 2 and re.fullmatch('[A-Za-z0-9][A-Za-z0-9_-]{0,63}', sys.argv[1]),
            'Use python3 scripts/checkpoint.py followed by a new short folder name.')
    outputs = ROOT.parent / 'outputs'
    outputs.mkdir(exist_ok=True)
    require(not outputs.is_symlink(), 'Choose a local outputs directory.')
    target = outputs / sys.argv[1]
    require(not target.exists() and not target.is_symlink(), 'Choose a new name. Earlier checkpoints are kept.')
    source, materials = files()
    check_current()
    with TemporaryDirectory(dir=outputs) as work:
        draft = Path(work) / target.name
        draft.mkdir(mode=0o700)
        pack(draft / 'Demi-source.zip', source, Path('.'), 'Demi')
        pack(draft / 'Demi-review.zip', materials, KIT, 'Demi-review')
        for path in sorted(materials):
            copy = draft / 'Demi-review' / path.relative_to(KIT)
            copy.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, copy)
        (draft / 'SHA256SUMS.txt').write_text(''.join(
            f'{digest(path)}  {path.name}\n' for path in sorted(draft.glob('*.zip'))))
        draft.rename(target)
    print('Private checkpoint saved in', target)


if __name__ == '__main__':
    main()
