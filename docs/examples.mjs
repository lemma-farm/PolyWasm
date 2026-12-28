const number = (label, path, min, max, step = 'any') => ({label, path, min, max, step});
const select = (label, path, choices) => ({label, path, choices});
const E = number('Young’s modulus', 'materials.E', 1, 1e9);
const nu = number('Poisson’s ratio', 'materials.nu', 0, .49);
export const suiteSparse = {
  'Eigen::CholmodDecomposition':'CHOLMOD Auto',
  'Eigen::CholmodSupernodalLLT':'CHOLMOD Super LLᵀ',
  'Eigen::CholmodSimplicialLLT':'CHOLMOD LLᵀ',
  'Eigen::CholmodSimplicialLDLT':'CHOLMOD LDLᵀ',
  'Eigen::UmfPackLU':'UMFPACK LU',
  'Eigen::SPQR':'SPQR'
};
export const linear = select('Linear solver', 'solver.linear.solver', [
  'Eigen::SimplicialLDLT', 'Eigen::SparseLU', 'Eigen::ConjugateGradient', 'AMGCL',
  ...Object.keys(suiteSparse)
]);
const nonlinear = select('Optimizer', 'solver.nonlinear.solver', ['Newton','L-BFGS']);
const load = number('End traction Y', 'boundary_conditions.neumann_boundary.0.value.1', -200, 200);
const refs = number('Refinements', 'geometry.n_refs', 1, 4, 1);

export const examples = [
  {
    id:'cantilever', title:'Cantilever beam', type:'Linear elasticity',
    detail:'A fixed left face supports a downward load on the free end.',
    assets:['beam.msh'], params:[load,E,nu,linear], warp:3
  },
  {
    id:'twist', title:'Twisted bar', type:'Transient elasticity',
    detail:'A neo-Hookean bar twists about its long axis over one second.',
    assets:['bar-651.msh'], params:[number('Time steps', 'time.time_steps', 4, 40, 1),E,nu,linear], warp:1
  },
  {
    id:'stretch', title:'Cube stretch', type:'Nonlinear elasticity',
    detail:'Opposite faces pull apart while the other four contract freely.',
    assets:['cube.msh'], params:[number('Right face X', 'boundary_conditions.dirichlet_boundary.1.value.0', 0, .5), nu, nonlinear,linear], warp:2
  },
  {
    id:'plate', title:'Plate with a hole', type:'Laplacian',
    detail:'A perforated plate samples the Franke function with Dirichlet boundaries.',
    assets:['plate_hole.obj'], params:[linear], flat:true, warp:0
  },
  {
    id:'laplace', title:'Laplace cube', type:'Laplacian',
    detail:'Compare the scalar field on a unit cube at different mesh resolutions.',
    assets:['cube.msh'], params:[refs,linear], warp:0
  },
  {
    id:'impact', title:'Cube impact', type:'IPC contact',
    detail:'A falling elastic cube compresses against a fixed block under gravity.',
    assets:['cube.msh'], params:[
      number('Young’s modulus', 'materials.0.E', 10000, 1e6),
      number('Density', 'materials.0.rho', 100, 2000),
      number('Time steps', 'time.time_steps', 8, 40, 1)
    ], warp:1
  },
  {
    id:'fit', title:'Material fitting', type:'Adjoint optimization',
    detail:'Fit Young’s modulus to a target end displacement using the adjoint gradient.',
    assets:['cube.msh','state.json'], warp:2,
    params:[
      number('Target Y','functionals.0.target_displacement.1',-.6,-.05),
      number('Initial log E','parameters.0.initial.0',8,12),
      select('Optimizer','solver.nonlinear.solver',['L-BFGS','L-BFGS-B','BFGS','GradientDescent','ADAM','MMA']),
      number('Iteration limit','solver.nonlinear.max_iterations',1,200,1)
    ]
  }
];

export function setParameter(input, path, value) {
  const keys = path.split('.');
  const key = keys.pop();
  const holder = keys.reduce((obj,k) => obj[k], input);
  holder[key] = value;
  if (input.states && path === 'solver.nonlinear.solver') {
    input.solver.linear.solver = value === 'BFGS' ? 'Eigen::PartialPivLU' : 'Eigen::SimplicialLDLT';
    holder.grad_norm_tol = value === 'MMA' ? 1e-5 : 1e-7;
    if (value === 'ADAM') holder.ADAM = { alpha:.1 };
    else delete holder.ADAM;
    // MMA supplies its own step and requires an explicitly disabled line search.
    if (['L-BFGS-B','MMA'].includes(value)) holder.box_constraints = { bounds:[6,14], max_change:1 };
    else delete holder.box_constraints;
    if (value === 'MMA') holder.line_search = {method:'None'};
    else delete holder.line_search;
  }
}
