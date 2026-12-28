#!/usr/bin/env bash
# Called with an active Emscripten SDK. Keep SuiteSparse's own CMake project
# separate from PolyFEM so it never picks up a native BLAS or a system SPQR.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
math=$1
jobs=${BUILD_JOBS:-12}
python3 "$here/sources.py" "$math"

# Upstream's test/wasm/run.sh uses this portable SIMD128 target. Leave relaxed
# operations disabled. Only the small LAPACK subset in targets.cmake is needed.
emmake make -C "$math/OpenBLAS" libs -j"$jobs" HOSTCC=gcc CC=emcc AR=emar RANLIB=emranlib \
    TARGET=WASM128_GENERIC WASM_RELAXED_SIMD=0 USE_THREAD=0 NOFORTRAN=1 \
    NO_LAPACK=1 NO_LAPACKE=1 COMMON_OPT=-O2 COLORCODE=0
emcmake cmake -S "$math/SuiteSparse" -B "$math/build" -G Ninja \
    -DCMAKE_INSTALL_PREFIX="$math/install" -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_C_FLAGS_RELEASE='-O2 -DNDEBUG' -DCMAKE_CXX_FLAGS_RELEASE='-O2 -DNDEBUG' \
    -DCMAKE_C_FLAGS=-fexceptions -DCMAKE_CXX_FLAGS=-fexceptions \
    -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON -DBUILD_TESTING=OFF \
    -DSUITESPARSE_USE_OPENMP=OFF -DSUITESPARSE_USE_CUDA=OFF \
    -DSUITESPARSE_USE_FORTRAN=OFF -DSUITESPARSE_USE_PYTHON=OFF \
    -DSUITESPARSE_ENABLE_PROJECTS='cholmod;umfpack;spqr' \
    -DCHOLMOD_PARTITION=ON -DCHOLMOD_SUPERNODAL=ON \
    -DBLA_VENDOR=Generic -DBLAS_LIBRARIES=openblas -DLAPACK_LIBRARIES=openblas
cmake --build "$math/build" --target install -j "$jobs"
