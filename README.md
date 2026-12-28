# PolyWasm

[**Open the browser solver**](https://lemma-farm.github.io/PolyWasm/) · [Twist a 3D bar](https://lemma-farm.github.io/PolyWasm/?example=twist) · [Fit a material parameter](https://lemma-farm.github.io/PolyWasm/?example=fit)

PolyWasm builds the [PolyFEM C++ CLI](https://github.com/polyfem/polyfem/tree/76205bfd1247570abbb9e552347b8b44cc62b0b2) and its optimizer dependencies into a WebAssembly module. Each example starts with JSON and a mesh. A Web Worker assembles and solves the system locally on the CPU in double precision. WebGL 2 draws the resulting fields. GitHub Pages serves static files only. Your imported files stay in the browser.

Try changing the cantilever's **End traction Y** from `-20` to `-10` and pressing **Run simulation**. The peak displacement halves from about 0.449 to 0.225. **Warp** changes only the displayed geometry. Drag to rotate, scroll or pinch to zoom, and reset the camera to fit the current magnification. Play or scrub time steps and optimization iterations on a fixed color scale. **VTU** downloads the current frame. **Run log** includes all input and output files.

## Examples

These inputs adapt the [PolyFEM guide](https://polyfem.github.io/guide/first-simulation/), [polyfem-data](https://github.com/polyfem/polyfem-data/tree/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d) and the [adjoint tutorial](https://polyfem.github.io/tutorials/trajectory-optimization/trajectory-optimization/). The [local inputs](docs/examples) use relative paths, synchronous output, and modest meshes and time grids for interactive use.

| Run in the browser | Default problem | Upstream starting point |
| --- | --- | --- |
| [Cantilever beam](https://lemma-farm.github.io/PolyWasm/?example=cantilever) | 3D linear elasticity with an end traction. The mesh was converted to Gmsh 4.1 with the original 739 vertices and 2,886 tetrahedra. | [square_beam.mesh][beam] |
| [Twisted bar](https://lemma-farm.github.io/PolyWasm/?example=twist) | 651 tetrahedra, 2.4 radians of prescribed rotation in 10 steps, no contact. | [twist-bar.json][twist] and [bar-651.msh][bar] |
| [Cube stretch](https://lemma-farm.github.io/PolyWasm/?example=stretch) | Prescribed displacements on opposing faces of a neo-Hookean cube with 384 tetrahedra. | [neohookean.json][stretch] |
| [Plate with a hole](https://lemma-farm.github.io/PolyWasm/?example=plate) | 2D Laplacian with the Franke function on 16,797 triangles. | [plate_hole.json][plate] and [plate_hole.obj][obj] |
| [Laplace cube](https://lemma-farm.github.io/PolyWasm/?example=laplace) | Scalar field on a unit cube after three refinements, 3,072 tetrahedra. | [laplace.json][laplace] |
| [Cube impact](https://lemma-farm.github.io/PolyWasm/?example=impact) | 3D IPC contact in 16 steps. A falling cube compresses against a wider fixed block. | [2-cubes.json][impact] and the [IPC guide](https://polyfem.github.io/tutorials/ipc_quick_start_guide/ipc_quick_start_guide/) |
| [Material fitting](https://lemma-farm.github.io/PolyWasm/?example=fit) | An inverse problem with one parameter, log E. L-BFGS starts at E = 20,000 and fits E ≈ 9,763.80 for a target end displacement of −0.3. | New example following [material-opt][fit] |

The cube examples use [cube.msh][cube]. See the [data license](docs/examples/LICENSE).

[beam]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/square_beam.mesh
[twist]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/standard/twist-bar.json
[bar]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/contact/meshes/3D/simple/bar/bar-651.msh
[stretch]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/standard/neohookean.json
[plate]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/standard/plate_hole.json
[obj]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/standard/plate_hole.obj
[laplace]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/standard/laplace.json
[impact]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/contact/examples/3D/unit-tests/2-cubes.json
[cube]: https://github.com/polyfem/polyfem-data/blob/b65a2cb0c06ea39a06bf15ab8e673b9a72887f4d/contact/meshes/3D/simple/cube.msh
[fit]: https://github.com/polyfem/differentiability-data/tree/e97645ba3e78f5b44c9a13f3b056b206d6810849/optimizations/material-opt

## Run your own problem

Choose **Import files** and select the main JSON, meshes and supporting files together. Use **Open folder** for nested paths. You can edit each JSON file from the dropdown. Select the main JSON again before pressing **Run JSON**. Use relative paths for inputs and outputs, keep output names distinct from inputs, and set `output.paraview.async` to `false`. For a static preview use `output.paraview.file_name` of `result.vtu` and include `"solution"` in `output.paraview.fields`. See the [JSON reference](https://polyfem.github.io/json/) and [working input](docs/examples/stretch.json).

The viewer reads PolyFEM’s raw appended VTU fields with linear triangles, quads or tetrahedra. It displays scalars directly and interprets vectors as displacements, coloring by magnitude. For multi-state optimizations it previews state zero. Use the file downloads for other fields, cell types and states. In the web UI a top-level `states` array selects `--ns` for the pinned optimization schema, which validates functionals separately.

## SuiteSparse

Try [CHOLMOD on the beam](https://lemma-farm.github.io/PolyWasm/?example=cantilever&solver=CholmodSupernodalLLT), [UMFPACK on the plate](https://lemma-farm.github.io/PolyWasm/?example=plate&solver=UmfPackLU) or [SPQR on the cube](https://lemma-farm.github.io/PolyWasm/?example=laplace&solver=SPQR). The **Linear solver** dropdown also works on the twisted bar and cube stretch. The URL remembers your example and solver. Other parameter edits are local. Use **Reset** to restore the example's defaults.

| Value of `solver.linear.solver` in JSON | Method |
| --- | --- |
| `Eigen::CholmodDecomposition` | CHOLMOD automatically selects its factorization strategy |
| `Eigen::CholmodSupernodalLLT` | Supernodal Cholesky using dense BLAS kernels |
| `Eigen::CholmodSimplicialLLT` | Simplicial Cholesky |
| `Eigen::CholmodSimplicialLDLT` | Simplicial LDLᵀ |
| `Eigen::UmfPackLU` | Multifrontal sparse LU for square systems |
| `Eigen::SPQR` | SuiteSparseQR sparse QR |

Eigen provides the C++ interfaces to the linked [SuiteSparse 7.14.1](https://github.com/DrTimothyAldenDavis/SuiteSparse/tree/v7.14.1) libraries. For symmetric positive definite systems, try CHOLMOD first. LU and QR can handle more general matrices. Larger factorizations can use substantial memory.

**Performance.** In one headless Chromium test on a loaded 3D cube with 24,576 tetrahedra and 14,739 degrees of freedom, the median linear solve took 550 ms for CHOLMOD Supernodal LLᵀ with OpenBLAS SIMD and 2,381 ms for Eigen SimplicialLDLT. Median CLI times including assembly and output were 1,083 and 2,889 ms. The [benchmark](tests/benchmark.mjs) warms each solver once, alternates the order over three measured runs and compares every displacement component. Timings depend on the machine, browser, sparsity pattern and mesh. The site's **Linear solve** metric comes from PolyFEM's `time_solving` on linear examples.

The [build](engine/suitesparse/build.sh) uses [OpenBLAS's WASM128_GENERIC target](https://github.com/OpenMathLib/OpenBLAS/blob/72195b1b288d3ec8fad0caa6d970bdbf16d549a4/docs/install.md#webassembly) with standard SIMD128 and no threads or relaxed SIMD. [The CMake recipe](engine/suitesparse/targets.cmake) compiles the necessary C translations of LAPACK from the same source tree. No Fortran compiler or Python runtime is needed by the site. CHOLMOD, UMFPACK and SPQR share AMD, CAMD, COLAMD, CCOLAMD, SuiteSparse_config, METIS ordering and the numerical kernels. Unrelated SuiteSparse packages such as GraphBLAS and KLU are outside this build.

The [PolySolve integration](engine/suitesparse/polysolve.patch) exposes SPQR headers to PolyFEM's constraint code and runs QR once per factorization. It keeps a compressed copy of the input matrix for UMFPACK iterative refinement after local constraint matrices go out of scope.

The combined WASM engine is distributed under GNU GPLv3. Individual components retain their own [notices](docs/engine/THIRD-PARTY-NOTICES.txt). The [source manifest](engine/dependencies.json) lists the exact upstream revisions and download locations. [Build scripts and patches](engine) are provided alongside the module.

## Optimizers

The build includes [PolySolve](https://github.com/polyfem/polysolve/tree/2c110641867c01de40418b56f2586f590c17c862), Eigen, LBFGSpp, finite-diff, AMGCL, Spectra, MMG, IPC Toolkit, libigl, HDF5 and their dependencies. See the [source revisions](engine/dependencies.json) and [third-party notices](docs/engine/THIRD-PARTY-NOTICES.txt).

- Use `Newton` or `DenseNewton` for problems that assemble Hessians. For projected or regularized steps, use the [strategy array syntax](https://github.com/polyfem/polysolve/blob/2c110641867c01de40418b56f2586f590c17c862/nonlinear-solver-spec.json), for example `"solver": {"nonlinear": {"solver": [{"type":"ProjectedNewton"}]}}`. Dense Newton materializes a dense matrix and needs quadratic memory. Reserve it for small systems.
- The [material fit](docs/examples/fit.json) offers L-BFGS, L-BFGS-B, BFGS, GradientDescent, ADAM and MMA. BFGS uses a dense linear solver. L-BFGS-B and MMA use box constraints on log E. MMA sets the line search to `None`.
- StochasticADAM and StochasticGradientDescent are available via JSON. The one-variable regression tests use zero dropout so the single component is preserved. Optimizers still require the derivatives and constraints appropriate to the problem.

## Use the module

Serve the checked-in site locally with `python3 -m http.server 8806 --directory docs` and open [localhost](http://127.0.0.1:8806/). Use a browser with WebAssembly SIMD128, WebGL 2, module workers and DecompressionStream. The site has no runtime package installation or server process beyond the static file host.

The [ES module](docs/engine/run.mjs) works in a browser worker and Node.js 20+. Run this example from the repository root with `node --input-type=module` or save it to an `.mjs` file there.

```js
import { readFile, writeFile } from 'node:fs/promises';
import { run } from './docs/engine/run.mjs';

const files = {
  'run.json': await readFile('docs/examples/stretch.json', 'utf8'),
  'cube.msh': await readFile('docs/examples/cube.msh')
};
const { status, outputs, elapsed } = await run(files, ['-j', 'run.json', '--max_threads', '1']);
if (status !== 0) throw Error('PolyFEM failed');
await writeFile('result.vtu', outputs['result.vtu']);
console.log('CLI time in ms', elapsed);
```

`run(files, args, print)` takes relative paths mapped to strings or Uint8Arrays, CLI arguments without the executable name and an optional log callback. It returns new files written under the job directory as Uint8Arrays. `instantiate(print)` exposes Emscripten's `FS` and `callMain` directly. The CLI also includes YAML, HDF5 and checkpoint input paths. The browser examples exercise JSON.

## Performance and scope

The browser streams and compiles the 6.4 MiB gzip module once while loading the mesh and worker. The compiled module survives cancellation. The worker creates a fresh instance with its own in-memory filesystem on each run and transfers output buffers to the viewer. WebGL draws only exterior faces of tetrahedral meshes and updates warp, shading and mesh lines in shaders. The canvas redraws on demand. **Run time** measures the CLI including output writes, excluding module loading, VTU parsing and rendering.

Solves use a single CPU worker with a growable wasm32 heap starting at 64 MiB. Large refinements, dense factorizations and long animations can exhaust browser memory. Keep the saved frame count small. The build omits Python, the desktop app, MISO, Inflator, Triangle, MPI, OpenMP, CUDA and native backends such as Pardiso, MKL, Hypre and SuperLU. The examples cover a subset of PolyFEM. Advanced remeshing and arbitrary high-order inputs have not been validated.

## Rebuild from source

On Linux install Git, Python 3, CMake (tested with 3.31.10), Ninja, GNU patch, Make, GCC, curl and tar. Run the following from the repository root. The build fetches Emscripten 3.1.74 and upstream sources, then generates the module and notices in `docs/engine`. Lower the job count on memory-constrained machines.

```sh
BUILD_JOBS=4 ./engine/build.sh
```

Set `EMSDK` to reuse an activated SDK, `POLYFEM_TOOLS` for a separate work directory (default `.work`), or `CPM_SOURCE_CACHE` for the package cache. [build.sh](engine/build.sh) pins the three patched checkouts and uses PolyFEM's CPM recipes plus the separate SuiteSparse build. SuiteSparse and OpenBLAS are extracted under the work directory in `math/`. To relink with a changed library, edit the corresponding source in your own checkout, pass it via the matching `-DCPM_<name>_SOURCE=/absolute/path` CMake option in the script and rebuild. The browser scheduler and initial portability adaptations follow [ParaWeb](https://github.com/lemma-farm/paraweb/tree/main/paraweb/polyfem-wasm).

- [PolyFEM patch](engine/polyfem.patch) builds the original CLI as an ES module, uses synchronous logging, reports exceptions, fixes 32-bit shifts and selects a portable SVD path. The [serial adapter](engine/serial) runs TBB loops on one worker.
- [PolySolve patch](engine/polysolve.patch) uses a fused residual and `nextafter` for the downward CCD step bound, provides dense conversion of assembled sparse Hessians, and fixes ADAM's first step, persistent moments and stochastic mask size.
- [MshIO patch](engine/mshio.patch) handles desktop Gmsh 4.1 files with 8-byte indices in a 32-bit address space, checks ranges and writes desktop-compatible files.

## Verification

```sh
npm test
node tests/native.mjs /path/to/PolyFEM_bin --suitesparse
./engine/suitesparse/test-openblas.sh  # after building the numerical libraries
npm ci
npx playwright install chromium
npm run test:browser -- https://lemma-farm.github.io/PolyWasm/
npm run benchmark -- https://lemma-farm.github.io/PolyWasm/
```

The native comparison needs the same PolyFEM revision with optimization enabled. It matches solution components at corresponding spatial coordinates in all 48 output frames and checks the fitted parameter history. The largest observed absolute component difference was 2.96 × 10⁻¹¹ on the impact example. This comparison measures agreement with native execution. Discretization error requires a separate analysis.

With `--suitesparse`, the comparison also runs all six SuiteSparse choices on five examples. Across 90 additional frames the maximum component difference from the native default solvers was 2.47 × 10⁻¹².

The browser test checks the six solver selections, rendered WebGL pixels, updated loads, playback, downloads, the ADAM log, one engine download and a local import with networking disabled. To test locally, start the static server above and run `npm run test:browser`. Set `CHROMIUM` to use an existing executable. GitHub Pages publishes `docs/` from `main`.
