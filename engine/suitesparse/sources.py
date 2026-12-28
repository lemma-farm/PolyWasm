"""Fetch the two pinned source trees into a persistent, isolated build area."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

deps = json.loads((Path(__file__).resolve().parents[1] / 'dependencies.json').read_text())
root = Path(sys.argv[1])
root.mkdir(parents=True, exist_ok=True)
for name in ['OpenBLAS', 'SuiteSparse']:
    dep = deps[name]
    folder = root / name
    if folder.exists():
        if (folder / '.polywasm-source').read_text() != dep['sha256']:
            raise SystemExit(f'Another {name} revision is in {folder}. Use a fresh POLYFEM_TOOLS directory.')
        continue
    archive = root / (name + '.tar.gz')
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        download = archive if archive.exists() else Path(tmp) / 'download'
        if not download.exists():
            subprocess.run(['curl', '--fail', '--location', '--retry', '3', dep['url'], '-o', download], check=True)
        checksum = hashlib.sha256()
        with download.open('rb') as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                checksum.update(chunk)
        if checksum.hexdigest() != dep['sha256']:
            raise SystemExit(f'Checksum failed for {name} at {download}')
        download.replace(archive)
        subprocess.run(['tar', 'xzf', archive, '--strip-components=1', '-C', tmp], check=True)
        (Path(tmp) / '.polywasm-source').write_text(dep['sha256'])
        Path(tmp).rename(folder)
