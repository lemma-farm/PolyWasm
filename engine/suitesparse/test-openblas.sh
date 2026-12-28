#!/usr/bin/env bash
# Run OpenBLAS's WASM numerical suite against the archive linked into PolyFEM.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
work=${POLYFEM_TOOLS:-$root/.work}
sdk=${EMSDK:-$work/emsdk}
source "$sdk/emsdk_env.sh" >/dev/null
cd "$work/math/OpenBLAS"
emcc -O2 -msimd128 -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=8MB \
    -sINITIAL_MEMORY=512MB -sMAXIMUM_MEMORY=4GB -sEXIT_RUNTIME=1 \
    -I. -Itest/wasm -o ../numerical.cjs \
    test/wasm/{main,ref_l1,ref_l2,ref_l3,check_l1,check_l2,check_l3}.c libopenblas.a
node ../numerical.cjs
