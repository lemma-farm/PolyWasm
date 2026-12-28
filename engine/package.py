"""Package the module for a static host. Preserve all Wasm offsets."""
from pathlib import Path
import gzip
import sys

source, dest, *build_dirs = map(Path, sys.argv[1:])
module = source.read_bytes()
# Third-party __FILE__ messages and HDF5 configuration strings contain
# absolute paths. Replace only directory prefixes, preserving lengths and
# function/file names, including on SDKs without compiler prefix mapping.
for directory in sorted([*build_dirs, Path.home()], key=lambda p: -len(str(p))):
    prefix = (str(directory.resolve()) + "/").encode()
    if len(prefix) > 2:
        module = module.replace(prefix, b"." * (len(prefix) - 1) + b"/")
with dest.open("wb") as stream, gzip.GzipFile(filename="", fileobj=stream, mode="wb", mtime=0) as out:
    out.write(module)
