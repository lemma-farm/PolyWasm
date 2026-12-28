# The parent project uses wasm32. Never search for host BLAS or SuiteSparse.
if(NOT EMSCRIPTEN)
    message(FATAL_ERROR "The PolyWasm numerical libraries require Emscripten.")
endif()
set(_prefix "${POLYWASM_MATH}/install")
set(_lapack "${POLYWASM_MATH}/OpenBLAS/lapack-netlib")

add_library(polywasm_openblas STATIC IMPORTED GLOBAL)
set_target_properties(polywasm_openblas PROPERTIES
    IMPORTED_LOCATION "${POLYWASM_MATH}/OpenBLAS/libopenblas.a")

# OpenBLAS supplies C translations of LAPACK for builds without Fortran.
# Include the factorization and reflector routines and their dependencies.
# CHOLMOD dispatches on precision and real/complex type at runtime.
add_library(polywasm_lapack STATIC)
target_compile_options(polywasm_lapack PRIVATE -msimd128)
target_link_options(polywasm_lapack INTERFACE -msimd128)
target_link_libraries(polywasm_lapack PUBLIC polywasm_openblas)
foreach(p IN ITEMS s d c z)
    foreach(routine IN ITEMS potrf potrf2 larf larfg larft larft_lvl2 larfb lacpy ladiv)
        target_sources(polywasm_lapack PRIVATE "${_lapack}/SRC/${p}${routine}.c")
    endforeach()
    target_sources(polywasm_lapack PRIVATE "${_lapack}/SRC/ila${p}lc.c" "${_lapack}/SRC/ila${p}lr.c")
endforeach()
foreach(routine IN ITEMS ieeeck iparmq ilaenv disnan sisnan dlaisnan slaisnan
                         dlapy2 dlapy3 slapy2 slapy3 zlacgv clacgv)
    target_sources(polywasm_lapack PRIVATE "${_lapack}/SRC/${routine}.c")
endforeach()
foreach(routine IN ITEMS lsame dlamch slamch)
    target_sources(polywasm_lapack PRIVATE "${_lapack}/INSTALL/${routine}.c")
endforeach()

foreach(lib IN ITEMS SuiteSparseConfig AMD CAMD COLAMD CCOLAMD CHOLMOD UMFPACK SPQR)
    string(TOLOWER "${lib}" filename)
    add_library(SuiteSparse::${lib} STATIC IMPORTED GLOBAL)
    set_target_properties(SuiteSparse::${lib} PROPERTIES
        IMPORTED_LOCATION "${_prefix}/lib/lib${filename}.a"
        INTERFACE_INCLUDE_DIRECTORIES "${_prefix}/include/suitesparse")
endforeach()
target_link_libraries(SuiteSparse::CHOLMOD INTERFACE
    SuiteSparse::AMD SuiteSparse::CAMD SuiteSparse::COLAMD SuiteSparse::CCOLAMD
    SuiteSparse::SuiteSparseConfig polywasm_lapack)
target_link_libraries(SuiteSparse::UMFPACK INTERFACE SuiteSparse::CHOLMOD)
target_link_libraries(SuiteSparse::SPQR INTERFACE SuiteSparse::CHOLMOD)
