"""Collect redistribution notices for the solver and numerical libraries."""
import re
import sys
from pathlib import Path

cache, polyfem, sdk, destination = map(Path, sys.argv[1:])
math = polyfem.parent / 'math'
suite = math / 'SuiteSparse'
blas = math / 'OpenBLAS'
packages = {"PolyFEM": polyfem, "Emscripten": sdk,
            "LLVM libc++": sdk / "system/lib/libcxx",
            "LLVM libc++abi": sdk / "system/lib/libcxxabi",
            "musl": sdk / "system/lib/libc/musl"}
for name, path in re.findall(r"^CPM_PACKAGE_(.*?)_SOURCE_DIR:INTERNAL=(.*)$", cache.read_text(), re.M):
    packages[name] = Path(path)
headers = {"geogram_multi_precision": "MultiPrecision_psm.h", "natsort": "strnatcmp.h"}
with destination.open("w", encoding="utf-8") as out:
    print("""PolyFEM browser engine and its bundled dependencies

The combined WebAssembly engine includes GPL components and is distributed
under GNU GPL version 3. See the GPL text below. The components retain their
individual copyright and license notices.

Source code, build scripts and patches:
https://github.com/lemma-farm/PolyWasm/tree/main/engine
Exact upstream source locations, revisions and archive checksums:
https://github.com/lemma-farm/PolyWasm/blob/main/engine/dependencies.json

=== SuiteSparse_config ===

SuiteSparse_config, Copyright (c) 2012-2024, Timothy A. Davis.
All Rights Reserved. BSD-3-Clause (terms as in AMD below).
""", file=out)
    for lib in ['AMD', 'CAMD', 'COLAMD', 'CCOLAMD', 'CHOLMOD', 'UMFPACK', 'SPQR']:
        print(f"\n=== {lib} ===\n", file=out)
        print((suite / lib / 'Doc/License.txt').read_text(), file=out)
    for name, path in [('SuiteSparse METIS', suite / 'CHOLMOD/SuiteSparse_metis/LICENSE.txt'),
                       ('OpenBLAS', blas / 'LICENSE'),
                       ('GotoBLAS', blas / 'GotoBLAS_00License.txt'),
                       ('LAPACK', blas / 'lapack-netlib/LICENSE')]:
        print(f"\n=== {name} ===\n", path.read_text(), file=out)
    for name, folder in sorted(packages.items(), key=lambda pair: pair[0].lower()):
        print(f"\n=== {name} ===\n", file=out)
        if name == "spectra":
            print((folder / "include/SymEigsSolver.h").read_text().split("#ifndef")[0], file=out)
            print((packages["eigen"] / "COPYING.MPL2").read_text(), file=out)
            continue
        if name in headers:
            source = (folder / headers[name]).read_text()
            print(source[source.index("/*"):source.index("*/") + 2], file=out)
            continue
        notices = sorted(f for f in folder.iterdir() if f.is_file() and
                         f.name.upper().startswith(("COPYING", "COPYRIGHT", "LICENSE", "LICENCE", "NOTICE")))
        if not notices:
            raise RuntimeError(f"No notice found for {name} at {folder}")
        for notice in notices:
            print(f"--- {notice.name} ---\n{notice.read_text(errors='replace')}", file=out)
