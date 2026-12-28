#!/usr/bin/env bash
# Build the pinned upstream solver and its original CLI for a Web Worker.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
tools_dir="${POLYFEM_TOOLS:-$root/.work}"
work="$tools_dir"
sdk="${EMSDK:-$tools_dir/emsdk}"
export PATH="$tools_dir/build-env/bin:$PATH"
mkdir -p "$work"
if [[ ! -x "$sdk/upstream/emscripten/emcc" ]]; then
    [[ -d "$sdk" ]] || git clone --depth 1 https://github.com/emscripten-core/emsdk.git "$sdk"
    "$sdk/emsdk" install 3.1.74
    "$sdk/emsdk" activate 3.1.74
fi
source "$sdk/emsdk_env.sh" >/dev/null
# Use separate checkouts so the native build and shared CPM cache stay pristine.
prepare_checkout() {
    local name=$1 repository=$2 revision=$3
    local patch="$here/$4"
    local source="$work/$name"
    if [[ ! -d "$source/.git" ]]; then
        git init -q "$source"
        git -C "$source" fetch --quiet --depth 1 "$repository" "$revision"
        git -C "$source" checkout --quiet --detach FETCH_HEAD
    fi
    if [[ $(git -C "$source" rev-parse HEAD) != "$revision" ]]; then
        echo "Expected $source at $revision." >&2
        exit 1
    fi
    if ! git -C "$source" apply --reverse --check "$patch" 2>/dev/null; then
        git -C "$source" apply --whitespace=nowarn "$patch"
    fi
}
prepare_checkout src https://github.com/polyfem/polyfem.git \
    76205bfd1247570abbb9e552347b8b44cc62b0b2 polyfem.patch
prepare_checkout polysolve https://github.com/polyfem/polysolve.git \
    2c110641867c01de40418b56f2586f590c17c862 polysolve.patch
prepare_checkout mshio https://github.com/qnzhou/MshIO.git 29d0263b45bbbb2931ecbe892d0d7f0f3a493d0c mshio.patch
git -C "$work/polysolve" apply --reverse --check "$here/suitesparse/polysolve.patch" 2>/dev/null || \
    git -C "$work/polysolve" apply "$here/suitesparse/polysolve.patch"
"$here/suitesparse/build.sh" "$work/math"
cmake_args=()
for backend in MPI ACCELERATE SUPERLU MKL CUSOLVER PARDISO HYPRE; do
    cmake_args+=("-DPOLYSOLVE_WITH_${backend}=OFF")
done
for option in TESTS MISO CCACHE OPENMP PYTHON; do
    cmake_args+=("-DPOLYFEM_WITH_${option}=OFF")
done
# MMG finds libm by probing the host and generates optional Fortran
# headers with Perl. Use Emscripten libm and build the C interface only.
emcmake cmake -S "$work/src" -B "$work/build" -G Ninja \
    -DPOLYFEM_WITH_OPTIMIZATION=ON -DPOLYFEM_WITH_MMG=ON \
    -DM_LIB:STRING=m -DCMAKE_DISABLE_FIND_PACKAGE_Perl=TRUE \
    -DPOLYSOLVE_WITH_AMGCL=ON -DPOLYSOLVE_WITH_SPECTRA=ON \
    -DPOLYSOLVE_WITH_CHOLMOD=ON -DPOLYSOLVE_WITH_UMFPACK=ON -DPOLYSOLVE_WITH_SPQR=ON \
    -DPOLYWASM_MATH="$work/math" -DPOLYWASM_SUITE_TARGETS="$here/suitesparse/targets.cmake" \
    -DCPM_MshIO_SOURCE="$work/mshio" -DCPM_polysolve_SOURCE="$work/polysolve" \
    -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS_RELEASE='-O2 -DNDEBUG' -DCMAKE_C_FLAGS_RELEASE='-O2 -DNDEBUG' \
    -DZLIB_BUILD_SHARED=OFF -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
    -DCMAKE_PROJECT_TOP_LEVEL_INCLUDES="${POLYFEM_SERIAL_CMAKE:-$here/serial/tbb.cmake}" \
    -DCPM_SOURCE_CACHE="${CPM_SOURCE_CACHE:-$HOME/.cache/CPM}" \
    -DCMAKE_C_FLAGS=-fexceptions -DCMAKE_CXX_FLAGS=-fexceptions \
    -DPOLYFEM_THREADING=NONE -DPOLYFEM_PORTABLE_BUILD=ON \
    -DIPC_TOOLKIT_WITH_ABSEIL=OFF -DIPC_TOOLKIT_WITH_FILIB=OFF \
    -DIPC_TOOLKIT_WITH_SIMD=OFF -DIPC_TOOLKIT_WITH_MESHFEM_SPARSE=OFF \
    "${cmake_args[@]}"
cmake --build "$work/build" --target PolyFEM_bin -j "${BUILD_JOBS:-12}"

destination="$root/docs/engine"
mkdir -p "$destination"
install -m 644 "$work/build/polyfem.mjs" "$destination/"
python3 "$here/package.py" "$work/build/polyfem.wasm" "$destination/polyfem.wasm.gz" "$sdk" "$work" "${CPM_SOURCE_CACHE:-$HOME/.cache/CPM}"
python3 "$here/notices.py" "$work/build/CMakeCache.txt" "$work/src" \
    "$sdk/upstream/emscripten" "$destination/THIRD-PARTY-NOTICES.txt"
